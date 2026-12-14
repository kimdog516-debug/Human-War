/*
 * Scouting and migration (doc 2-2, 5, 6).
 * Scouting fills the scouting progress of the current land. Once the next land's
 * requirements are met, the whole tribe can migrate. More scouting above the
 * requirement means fewer deaths on the way.
 */
(function (HW) {
  const C = HW.CONFIG;
  const { RNG } = HW;
  const S = C.scouting;

  const stageIndex = (state) => C.stages.findIndex(s => s.id === state.stageId);

  // The land after this one, or the final crossing into the Americas.
  HW.nextStage = function (state) {
    const i = stageIndex(state);
    if (i < C.stages.length - 1) return Object.assign({ final: false }, C.stages[i + 1]);
    return Object.assign({ final: true, id: 'america', baseDeath: C.finalMigration.baseDeath }, C.finalMigration);
  };

  HW.migrationInfo = function (state, forced) {
    const next = HW.nextStage(state);
    const req = next.requires || {};
    const have = {
      scouting: state.scouting,
      toolmakers: HW.countJob(state.people, 'toolmaker'),
      hunters: HW.countJob(state.people, 'hunter')
    };
    const label = { scouting: 'scouting', toolmakers: 'toolmakers', hunters: 'hunters' };
    const needs = Object.keys(req).map(k => ({
      key: k, label: label[k], need: req[k], have: have[k], met: have[k] >= req[k]
    }));
    const M = C.migration;
    const over = Math.max(0, state.scouting - (req.scouting || 0));
    const base = next.baseDeath != null ? next.baseDeath : M.baseDeath;
    // A forced move after losing a war ignores the requirements and the scouting bonus (doc 4-1).
    let death = forced ? base : Math.max(M.minDeath, base - Math.floor(over / 10) * M.reductionPer10Over);
    if (state.fx.floresMigration) death -= C.speciesBonus.floresMigration;
    if (next.final && state.fx.merged.includes('denisovan')) death -= C.speciesBonus.denisovanAmerica;
    death = Math.max(0, death);
    return { next, needs, ok: forced || needs.every(n => n.met), death, forced: !!forced };
  };

  const floresGain = (state) => (state.fx.merged.includes('floresiensis') ? C.speciesBonus.floresScoutGain : 0);
  const scoutCfg = (state) => HW.currentStage(state).scouting;
  const membersMayScout = (state) => S.membersCanScoutIn.includes(state.stageId);

  HW.ACTIONS.scout = {
    id: 'scout',
    label: 'Scout',
    unitLabel: 'people',
    step: 1,
    pool(state) {
      return state.people.filter(p => !p.training && S.groups.includes(HW.ageGroup(p.age)) &&
        (p.job === 'scout' || (!p.job && membersMayScout(state))));
    },
    rank: (p) => (p.job === 'scout' ? 0 : 1),
    deathRate(state, p) {
      return scoutCfg(state).death * (p.job === 'scout' ? S.scoutDeathMultiplier : S.memberDeathMultiplier);
    },
    expected() { return 0; },
    gainText(state, n, plan) {
      const sc = scoutCfg(state);
      const goers = HW.planGoers(state, Object.assign({}, plan || state.plan, { scout: n })).scout;
      const avg = (sc.gainMin + sc.gainMax) / 2;
      const gain = goers.reduce((t, p) => t + sc.success * (avg + (p.job === 'scout' ? S.scoutBonusGain : 0) + floresGain(state)), 0);
      return `≈ +${HW.fmt(gain)}% scouting`;
    },
    describe(state) {
      const sc = scoutCfg(state);
      const scouts = HW.countJob(state.people, 'scout');
      const who = membersMayScout(state)
        ? `Scouts go first (you have ${scouts}), then members at ${HW.pct(sc.death * S.memberDeathMultiplier)} death risk.`
        : `Trained scouts only (you have ${scouts}).`;
      return `${who} ${Math.round(sc.success * 100)}% success for +${sc.gainMin}-${sc.gainMax}%, scouts ${HW.pct(sc.death * S.scoutDeathMultiplier)} risk.`;
    },
    resolve(state, n, ctx) {
      const sc = scoutCfg(state);
      const goers = HW.pickFor(state, this, n, ctx.huntersTaken, true);
      let gain = 0, found = 0;
      for (const p of goers) {
        if (RNG.chance(sc.success)) {
          gain += RNG.int(sc.gainMin, sc.gainMax) + (p.job === 'scout' ? S.scoutBonusGain : 0) + floresGain(state);
          found++;
        }
        if (RNG.chance(this.deathRate(state, p))) {
          HW.killPerson(state, ctx, p, 'scouting');
          ctx.events.push(`${p.name} (${p.age}) never came back from scouting.`);
        }
      }
      const before = state.scouting;
      state.scouting = Math.min(100, state.scouting + gain);
      ctx.scoutGain = state.scouting - before;
      if (goers.length && !found) ctx.events.push('The scouts found nothing new.');
      ctx.scoutFound = found;
      HW.rollEncounter(state, ctx);
    }
  };
  // Scouts pick after big-game hunters and before small game.
  HW.ACTION_ORDER.splice(1, 0, 'scout');
  HW.ACTION_DISPLAY.push('scout');

  // Whole-tribe move. Called instead of the year's hunting and gathering.
  HW.migrate = function (state, ctx, forced) {
    const info = HW.migrationInfo(state, forced);
    if (!info.ok) return false;
    state.fx.forcedMigration = false;
    state.fx.floresMigration = false;
    state.fx.encounter = null;   // whoever you met stays behind
    state.fx.alliance = false;
    state.fx.fullYears = 0;
    if (forced) ctx.events.push('Driven out by the enemy, the tribe sets off.');
    for (const p of state.people.slice()) {
      if (RNG.chance(info.death)) HW.killPerson(state, ctx, p, 'migration');
    }
    ctx.migratedTo = info.next.name;
    if (info.next.final) {
      if (state.people.length) {
        state.over = true;
        state.won = true;
        state.overReason = `Your tribe crossed into ${info.next.name}. The human journey across the world is complete.`;
      }
      return true;
    }
    state.stageId = info.next.id;
    state.stageYears = 0;
    state.scouting = 0;   // doc 5: scouting starts again from 0
    state.fx.stagesReached = Math.max(state.fx.stagesReached, C.stages.findIndex(x => x.id === state.stageId) + 1);
    ctx.events.push(`After a long journey, the tribe arrived in the ${info.next.name}.`);
    return true;
  };
})(window.HW);
