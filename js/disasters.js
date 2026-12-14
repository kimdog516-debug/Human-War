/*
 * Disasters (doc 7). Each year one possible disaster is rolled for 5 years ahead,
 * so a shaman can foresee it. Predator attacks and eruptions show omens 2-3 years before.
 * Leaving the land during a volcano's omens avoids it.
 */
(function (HW) {
  const C = HW.CONFIG;
  const D = C.disasters;
  const { RNG } = HW;

  function chanceOf(state, id) {
    const d = D.list[id];
    if (d.stages && !d.stages.includes(state.stageId)) return 0;
    if (d.oncePerGame && state.fx.volcanoUsed) return 0;
    if (id === 'epidemic' && state.people.length >= d.bigTribe) return d.chanceBigTribe;
    return d.chance;
  }

  HW.predictChance = function (state) {
    const n = HW.shamanCount(state);
    const S = C.jobs.list.shaman;
    return n ? Math.min(S.predictMax, S.predictBase + (n - 1) * S.predictPerExtra) : 0;
  };

  // Roll the disaster (if any) for the year `leadYears` ahead.
  function schedule(state, ctx) {
    const year = state.year + D.leadYears;
    const last = state.fx.schedule.length ? state.fx.schedule[state.fx.schedule.length - 1].id : state.fx.lastDisaster;
    for (const id of RNG.shuffle(Object.keys(D.list))) {
      if (id === last) continue;   // never the same disaster twice in a row
      if (!RNG.chance(chanceOf(state, id))) continue;
      const d = D.list[id];
      const ev = { id, year, stage: state.stageId, omenFrom: d.omen ? year - RNG.int(d.omenYears[0], d.omenYears[1]) : null };
      if (d.oncePerGame) state.fx.volcanoUsed = true;
      state.fx.schedule.push(ev);
      if (RNG.chance(HW.predictChance(state))) {
        ev.foreseen = true;
        ctx.events.push(`The shaman foresees: ${d.name.toLowerCase()} in ${D.leadYears} years.`);
      }
      return;
    }
  }

  function epidemic(state, ctx) {
    const d = D.list.epidemic;
    const extra = Math.max(0, d.extraDeath - HW.shamanCount(state) * C.jobs.list.shaman.epidemicReduction);
    for (const p of state.people.slice()) {
      const g = HW.ageGroup(p.age);
      if ((g === 'infant' || g === 'elder') && RNG.chance(extra)) HW.killPerson(state, ctx, p, 'disease');
    }
    ctx.events.push(`An epidemic swept through the camp (${ctx.deaths.disease || 0} died).`);
  }

  const STRIKE = {
    drought(state, ctx) {
      state.fx.drought = D.list.drought.turns;
      ctx.events.push(`Drought! Gathering is halved for ${D.list.drought.turns} years.`);
    },
    epidemic,
    predator(state, ctx) {
      const d = D.list.predator;
      const hunters = state.people.filter(p => p.job === 'hunter');
      if (hunters.length >= state.people.length * d.defendShare) {
        for (const p of hunters) if (RNG.chance(d.hunterDeath)) HW.killPerson(state, ctx, p, 'predators');
        ctx.events.push(`Predators attacked, but your hunters drove them off (${ctx.deaths.predators || 0} hunters died).`);
      } else {
        const weak = RNG.shuffle(state.people.filter(p => ['infant', 'elder'].includes(HW.ageGroup(p.age))));
        const n = Math.round(weak.length * d.victimShare);
        for (const p of weak.slice(0, n)) HW.killPerson(state, ctx, p, 'predators');
        ctx.events.push(n ? `Predators attacked the camp. Too few hunters to defend it: ${n} of the weakest were taken.` : 'Predators prowled around the camp, but took no one.');
      }
    },
    winter(state, ctx) {
      const d = D.list.winter;
      state.fx.winter = RNG.int(d.turns[0], d.turns[1]);
      ctx.events.push(`A harsh winter has begun and will last ${state.fx.winter} years. Food use rises.`);
    },
    volcano(state, ctx) {
      const victims = RNG.shuffle(state.people).slice(0, Math.round(state.people.length * D.list.volcano.deathShare));
      for (const p of victims) HW.killPerson(state, ctx, p, 'eruption');
      ctx.events.push(`The volcano erupted! ${victims.length} people died.`);
    },
    flood(state, ctx) {
      const d = D.list.flood;
      const lost = state.food * d.foodLoss;
      state.food -= lost;
      ctx.events.push(`A flood swept the coast: ${HW.fmt(lost)} stored food was lost.`);
      if (RNG.chance(d.epidemicChance)) epidemic(state, ctx);
    }
  };

  // Turn phase: omens, strikes, then roll the year ahead.
  HW.disasterTurn = function (state, ctx) {
    const keep = [];
    for (const ev of state.fx.schedule) {
      const d = D.list[ev.id];
      if (ev.year > state.year) {
        if (ev.omenFrom != null && state.year >= ev.omenFrom && ev.stage === state.stageId) ctx.events.push(RNG.pick(d.omen));
        keep.push(ev);
        continue;
      }
      if (ev.year < state.year) continue;
      // Strikes now, unless the land-bound ones were left behind.
      const moved = ev.stage !== state.stageId;
      if (moved && (ev.id === 'volcano' || d.stages)) {
        if (ev.id === 'volcano') ctx.events.push('Far behind you, the old land is buried in ash. You left just in time.');
        continue;
      }
      if (d.stages && !d.stages.includes(state.stageId)) continue;
      state.fx.lastDisaster = ev.id;
      ctx.disaster = d.name;
      STRIKE[ev.id](state, ctx);
    }
    state.fx.schedule = keep;
    schedule(state, ctx);
  };

  // Tribe split (doc 7): too big without a shaman.
  HW.splitTurn = function (state, ctx) {
    const S = C.jobs.list.shaman;
    if (state.people.length <= S.requiredAbovePop || HW.shamanCount(state) > 0) return;
    const leaving = RNG.shuffle(state.people).slice(0, Math.round(state.people.length * D.split.share));
    for (const p of leaving) HW.removePerson(state, ctx, p);
    ctx.events.push(`Without a shaman to hold them together, ${leaving.length} people left to form their own band.`);
  };

  HW.effectsTick = function (state) {
    if (state.fx.drought > 0) state.fx.drought--;
    if (state.fx.winter > 0) state.fx.winter--;
  };
})(window.HW);
