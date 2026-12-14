/*
 * Other human species (doc 4): encounters, alliance, war, merging and the Denisovan exchange.
 * The current meeting lives in state.fx.encounter:
 *   { id, size, start, status: 'met' | 'allied' | 'war', turns, ourStart, allianceOver }
 */
(function (HW) {
  const C = HW.CONFIG;
  const E = C.encounters;
  const { RNG } = HW;

  const done = (state) => (state.fx.done[state.stageId] = state.fx.done[state.stageId] || []);
  HW.speciesCfg = (id) => C.species[id];

  // Species still to be met in this land (in doc order).
  function available(state) {
    return Object.keys(C.species).filter(id => {
      const sp = C.species[id];
      return sp.sizes && sp.sizes[state.stageId] && !done(state).includes(id);
    });
  }

  function startEncounter(state, ctx, id, size) {
    const sp = C.species[id];
    state.fx.encounter = { id, size, start: size, status: 'met', turns: 0, ourStart: 0, allianceOver: false };
    ctx.events.push(sp.exchangeOnly
      ? `Your scouts met the ${sp.name}. They are willing to trade knowledge.`
      : `Your scouts met a band of ${size} ${sp.name}. Decide what to do.`);
    ctx.popups.push({ kind: 'encounter' });
  }

  // Called after scouting: a successful scouting trip may meet another species.
  HW.rollEncounter = function (state, ctx) {
    if (state.fx.encounter || !ctx.scoutFound) return;
    const chance = E.baseChance + Math.floor(state.scouting / 10) * E.per10Scouting;
    for (const id of RNG.shuffle(available(state))) {
      const sp = C.species[id];
      if (RNG.chance(chance * sp.encounterMult)) {
        const [a, b] = sp.sizes[state.stageId];
        startEncounter(state, ctx, id, RNG.int(a, b));
        return;
      }
    }
  };

  // Denisovans come to you once the tribe is big enough in Beringia.
  HW.checkDenisovans = function (state, ctx) {
    const sp = C.species.denisovan;
    if (state.fx.encounter || !sp.stages.includes(state.stageId) || done(state).includes('denisovan')) return;
    if (state.people.length >= HW.currentStage(state).popLimit * sp.appearsAtLimitShare) startEncounter(state, ctx, 'denisovan', 0);
  };

  // ---------- Choices (made between years) ----------
  HW.encounterOptions = function (state) {
    const enc = state.fx.encounter;
    if (!enc) return [];
    const sp = C.species[enc.id];
    if (sp.exchangeOnly) {
      const ok = state.food >= sp.exchangeFood && HW.countJob(state.people, 'toolmaker') >= sp.exchangeToolmakers;
      return [
        { id: 'exchange', label: 'Exchange', ok, why: ok ? `Costs ${sp.exchangeFood} food and sends ${sp.exchangeToolmakers} toolmaker to them.` : `Needs ${sp.exchangeFood} food and ${sp.exchangeToolmakers} toolmaker.` },
        { id: 'leave', label: 'Part ways', ok: true, why: 'They go their own way.' }
      ];
    }
    if (enc.status === 'war') return [];
    const mergeOk = state.people.length >= enc.size * E.mergeRatio;
    const opts = [
      { id: 'war', label: 'War', ok: true, why: `Up to ${E.war.maxTurns} years of battles. Their strength ${HW.fmt(enc.size * sp.combat)} vs yours ${HW.fmt(HW.combatPower(state.people))}.` },
      { id: 'merge', label: 'Merge', ok: mergeOk, why: mergeOk ? `Their ${enc.size} people join you.` : `Needs ${enc.size * E.mergeRatio}+ people (3x theirs).` }
    ];
    if (enc.status === 'met' && !enc.allianceOver) {
      opts.push({ id: 'ally', label: 'Alliance', ok: true, why: `${E.allianceTurns} years: food use -20%, deaths -1%. Then war or merge.` });
      opts.push({ id: 'leave', label: 'Keep away', ok: true, why: 'Nothing happens; they stay out of your way.' });
    }
    return opts;
  };

  function newcomers(state, n, origin) {
    const out = [];
    for (let i = 0; i < n; i++) {
      const r = RNG.next();
      const age = r < 0.2 ? RNG.int(5, 14) : r < 0.85 ? RNG.int(15, 39) : RNG.int(40, 55);
      const p = HW.createPerson(state, RNG.chance(0.5) ? 'M' : 'F', age);
      p.origin = origin;
      out.push(p);
    }
    return out;
  }

  // Returns a message to show the player, or null.
  HW.chooseEncounter = function (state, choice) {
    const enc = state.fx.encounter;
    if (!enc) return null;
    const sp = C.species[enc.id];
    const opt = HW.encounterOptions(state).find(o => o.id === choice);
    if (!opt || !opt.ok) return null;
    const close = () => { state.fx.encounter = null; done(state).push(enc.id); state.fx.alliance = false; };

    if (choice === 'leave') { HW.addLog(state, 'event', `You kept away from the ${sp.name}.`); close(); return null; }
    if (choice === 'ally') {
      enc.status = 'allied'; enc.turns = 0; state.fx.alliance = true;
      HW.addLog(state, 'event', `You made an alliance with the ${sp.name}.`);
      return null;
    }
    if (choice === 'war') {
      enc.status = 'war'; enc.turns = 0; enc.ourStart = state.people.length; state.fx.alliance = false;
      HW.addLog(state, 'event', `War with the ${sp.name} has begun.`);
      return null;
    }
    if (choice === 'merge') {
      state.people.push(...newcomers(state, enc.size, sp.name));
      state.fx.merged.push(enc.id);
      if (enc.id === 'floresiensis') state.fx.floresMigration = true;
      HW.addLog(state, 'event', sp.mergeText);
      close();
      return { title: `Merged with the ${sp.name}`, text: sp.mergeText, bonus: sp.mergeBonus };
    }
    if (choice === 'exchange') {
      state.food -= sp.exchangeFood;
      const tm = state.people.filter(p => p.job === 'toolmaker').sort((a, b) => b.age - a.age).slice(0, sp.exchangeToolmakers);
      for (const p of tm) state.people.splice(state.people.indexOf(p), 1);
      state.fx.merged.push(enc.id);
      HW.addLog(state, 'event', sp.mergeText);
      close();
      return { title: 'Exchange with the Denisovans', text: sp.mergeText, bonus: sp.mergeBonus };
    }
    return null;
  };

  // ---------- Each year ----------
  function warLosses(state, ctx, share) {
    const n = Math.max(1, Math.round(state.people.length * share));
    // Fighters fall first; hunters half as often.
    const pool = state.people.filter(p => HW.ageGroup(p.age) !== 'infant');
    const weighted = pool.map(p => ({ p, w: RNG.next() * (p.job === 'hunter' ? E.war.hunterLossMultiplier : 1) * (HW.ageGroup(p.age) === 'adult' ? 1.5 : 1) }))
      .sort((a, b) => b.w - a.w).slice(0, n);
    for (const { p } of weighted) HW.killPerson(state, ctx, p, 'war');
  }

  function endWar(state, ctx, won) {
    const enc = state.fx.encounter;
    const sp = C.species[enc.id];
    state.fx.encounter = null;
    done(state).push(enc.id);
    if (won) {
      const food = sp.warFood || E.war.winFood;
      state.food += food;
      state.fx.defeated.push(enc.id);
      ctx.events.push(`Victory over the ${sp.name}! +${food} food.` + (sp.warBonus ? ` ${sp.warBonus}` : ''));
      ctx.popups.push({ kind: 'message', title: `Victory over the ${sp.name}`, text: `+${food} food.` + (sp.warBonus ? ` ${sp.warBonus}` : '') });
    } else {
      const lost = state.food * E.war.loseFoodShare;
      state.food -= lost;
      state.fx.forcedMigration = true;
      ctx.events.push(`Defeat. The ${sp.name} took ${HW.fmt(lost)} food and drove your tribe away. You must leave next year.`);
      ctx.popups.push({ kind: 'message', title: 'Defeated', text: `The ${sp.name} took half your food. Next year the whole tribe is forced to migrate.` });
    }
  }

  HW.encounterTurn = function (state, ctx) {
    const enc = state.fx.encounter;
    if (!enc) return;
    const sp = C.species[enc.id];
    if (enc.status === 'allied') {
      enc.turns++;
      if (enc.turns >= E.allianceTurns) {
        enc.status = 'met'; enc.allianceOver = true; state.fx.alliance = false;
        ctx.events.push(`The alliance with the ${sp.name} has ended. Choose war or merging.`);
        ctx.popups.push({ kind: 'encounter' });
      }
      return;
    }
    if (enc.status !== 'war') return;
    if (sp.fleeChance && RNG.chance(sp.fleeChance)) {
      ctx.events.push(`The ${sp.name} slipped away into the forest.`);
      state.fx.encounter = null; done(state).push(enc.id);
      return;
    }
    enc.turns++;
    const ours = HW.combatPower(state.people);
    const theirs = enc.size * sp.combat;
    const share = E.war.loserLossMin + RNG.next() * (E.war.loserLossMax - E.war.loserLossMin);
    if (RNG.chance(ours / (ours + theirs))) {
      const lost = Math.max(1, Math.round(enc.size * share));
      enc.size = Math.max(0, enc.size - lost);
      ctx.events.push(`Battle ${enc.turns}: you won. ${lost} ${sp.name} fell (${enc.size} left).`);
    } else {
      const before = state.people.length;
      warLosses(state, ctx, share);
      ctx.events.push(`Battle ${enc.turns}: you lost. ${before - state.people.length} of your people fell.`);
    }
    if (!state.people.length) return;
    if (enc.size <= enc.start * E.war.winBelow) return endWar(state, ctx, true);
    if (enc.turns >= E.war.maxTurns) {
      const ourRatio = state.people.length / Math.max(1, enc.ourStart);
      const theirRatio = enc.size / enc.start;
      ctx.events.push(`After ${E.war.maxTurns} battles, you kept ${Math.round(ourRatio * 100)}% of your people and they kept ${Math.round(theirRatio * 100)}% of theirs.`);
      endWar(state, ctx, ourRatio >= theirRatio);
    }
  };
})(window.HW);
