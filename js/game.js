/*
 * Game state, the yearly turn, and saving.
 * A turn runs HW.TURN_PHASES in order. Later stages add phases
 * (scouting results, encounters, disasters, migration) by inserting into that list.
 */
(function (HW) {
  const C = HW.CONFIG;
  const { RNG } = HW;

  // ---------- New game ----------
  HW.newGame = function () {
    const s = {
      version: C.version,
      year: 1,
      stageId: C.start.stage,
      stageYears: 0,       // years spent in the current land (it dries out)
      scouting: 0,         // scouting progress of the current land, 0-100
      food: C.start.food,
      people: [],
      nextId: 1,
      log: [],
      plan: null,
      stats: { born: 0, died: 0, peakPop: 0, deathsBy: {} },
      over: false,
      overReason: ''
    };
    const ages = () => RNG.int(C.start.minAge, C.start.maxAge);
    for (let i = 0; i < C.start.males; i++) s.people.push(HW.createPerson(s, 'M', ages()));
    for (let i = 0; i < C.start.females; i++) s.people.push(HW.createPerson(s, 'F', ages()));
    s.stats.peakPop = s.people.length;
    s.plan = HW.defaultPlan(s);
    HW.addLog(s, 'event', `Your band of ${s.people.length} sets out on the ${HW.currentStage(s).name}.`);
    return s;
  };

  HW.addLog = function (state, type, text) {
    state.log.push({ year: state.year, type, text });
    if (state.log.length > C.ui.logLimit) state.log.splice(0, state.log.length - C.ui.logLimit);
  };

  // Remove a person and record why. Safe to call during any phase.
  HW.killPerson = function (state, ctx, person, cause) {
    const i = state.people.indexOf(person);
    if (i < 0) return;
    state.people.splice(i, 1);
    ctx.deaths[cause] = (ctx.deaths[cause] || 0) + 1;
    state.stats.died++;
    state.stats.deathsBy[cause] = (state.stats.deathsBy[cause] || 0) + 1;
    if (cause === 'hunting') ctx.events.push(`${person.name} (${person.age}) was killed on the hunt.`);
  };

  // ---------- Turn phases ----------
  const phaseActions = (state, ctx) => {
    if (ctx.plan.migrate) {
      if (HW.migrate(state, ctx)) return;   // the journey replaces this year's work
    }
    for (const id of HW.ACTION_ORDER) {
      const n = ctx.plan[id] || 0;
      if (n > 0) HW.ACTIONS[id].resolve(state, n, ctx);
    }
    HW.resolveGather(state, ctx);   // everyone who stayed home
    state.food += ctx.food.gathered + ctx.food.hunted;
  };

  const phaseEat = (state, ctx) => {
    const need = HW.foodNeed(state);
    ctx.food.eaten = Math.min(need, state.food);
    if (state.food >= need) { state.food -= need; return; }
    const missing = need - state.food;
    state.food = 0;
    let toDie = Math.ceil(missing * C.food.starvationDeathsPerFood - 1e-9);
    // Weakest first: the group order comes from config; within elders, the oldest first.
    for (const group of C.food.starvationOrder) {
      const victims = RNG.shuffle(state.people.filter(p => HW.ageGroup(p.age) === group));
      if (group === 'elder') victims.sort((a, b) => b.age - a.age);
      for (const p of victims) {
        if (toDie <= 0) break;
        HW.killPerson(state, ctx, p, 'starvation');
        toDie--;
      }
    }
    if (ctx.deaths.starvation) {
      ctx.events.push(`Food ran out: ${ctx.deaths.starvation} starved.`);
      HW.jobsOnStarvation(state, ctx);
    }
  };

  const phaseNaturalDeath = (state, ctx) => {
    const bonus = HW.modifiers.deathRateBonus(state);
    for (const p of state.people.slice()) {
      if (RNG.chance(Math.max(0, HW.deathRate(p) + bonus))) HW.killPerson(state, ctx, p, 'natural');
    }
  };

  const phaseAging = (state, ctx) => {
    state.stageYears = (state.stageYears || 0) + 1;
    for (const p of state.people) {
      p.age++;
      if (p.age === 15 && !p.training) ctx.comingOfAge.push(p);
    }
    HW.jobsOnAging(state, ctx);
    if (ctx.comingOfAge.length) {
      ctx.events.push(`${ctx.comingOfAge.map(p => p.name).join(', ')} came of age as tribe member${ctx.comingOfAge.length > 1 ? 's' : ''}.`);
    }
  };

  const phaseBirths = (state, ctx) => {
    const F = C.fertility;
    const hasMan = state.people.some(p => p.sex === 'M' && HW.ageGroup(p.age) === 'adult');
    if (F.needsAdultMale && !hasMan) {
      if (state.people.some(p => p.sex === 'F' && HW.fertilityRate(p.age) > 0)) {
        ctx.events.push('No adult man is left: no children can be born.');
      }
      return;
    }
    const lowFood = state.food < state.people.length;
    const mult = lowFood ? F.lowFoodMultiplier : 1;
    const bonus = HW.modifiers.birthRateBonus(state);
    const mothers = state.people.filter(p => p.sex === 'F' && HW.fertilityRate(p.age) > 0);
    const babies = [];
    for (const m of mothers) {
      if (!RNG.chance(HW.fertilityRate(m.age) * mult + bonus)) continue;
      const n = RNG.chance(F.twinRate) ? 2 : 1;
      for (let i = 0; i < n; i++) babies.push(HW.createPerson(state, RNG.chance(F.maleRate) ? 'M' : 'F', 0));
      if (n === 2) ctx.events.push(`${m.name} gave birth to twins!`);
    }
    state.people.push(...babies);
    ctx.born = babies.length;
    state.stats.born += babies.length;
    if (lowFood && mothers.length) ctx.events.push('Food stores are low, so fewer children were born.');
  };

  const phaseStorage = (state, ctx) => {
    const cap = HW.foodCap(state);
    if (state.food > cap) {
      ctx.food.spoiled = state.food - cap;
      state.food = cap;
      ctx.events.push(`${HW.fmt(ctx.food.spoiled)} food spoiled (storage holds ${HW.fmt(cap)}).`);
    }
  };

  const phaseLand = (state, ctx) => {
    const L = C.land;
    if (ctx.migratedTo || !state.stageYears || state.stageYears % L.warnEveryYears) return;
    const n = Math.floor(state.stageYears / L.warnEveryYears) - 1;
    const yieldNow = HW.landYield(state);
    const tail = yieldNow < 1 ? ` (the land gives ${Math.round(yieldNow * 100)}% of its food)` : '';
    ctx.events.push(L.warnings[n % L.warnings.length] + tail);
  };

  const phaseSummary = (state, ctx) => {
    for (const e of ctx.events) HW.addLog(state, 'event', e);
    const causes = Object.entries(ctx.deaths).filter(([, n]) => n > 0);
    const died = causes.reduce((s, [, n]) => s + n, 0);
    let deathText = `${died} died`;
    if (causes.length === 1) deathText += ` (${causes[0][0]})`;
    else if (causes.length > 1) deathText += ` (${causes.map(([c, n]) => `${n} ${c}`).join(', ')})`;
    const delta = state.food - ctx.foodStart;
    const sign = delta >= 0 ? '+' : '−';
    let text = `Year ${state.year}: `;
    if (ctx.migratedTo) text += `migrated to ${ctx.migratedTo}, `;
    text += `${ctx.born} born, ${deathText}, food ${sign}${HW.fmt(Math.abs(delta))}`;
    if (ctx.scoutGain) text += `, scouting +${ctx.scoutGain}%`;
    HW.addLog(state, 'summary', text);
    state.stats.peakPop = Math.max(state.stats.peakPop, state.people.length);
  };

  const phaseEndCheck = (state) => {
    if (state.won) return;
    if (state.people.length === 0) {
      state.over = true;
      state.overReason = 'Your tribe has died out.';
    }
    // Stage 2: population limit, resource exhaustion; stage 3: war loss.
  };

  HW.TURN_PHASES = [
    { id: 'actions', run: phaseActions },
    { id: 'eat', run: phaseEat },
    { id: 'naturalDeath', run: phaseNaturalDeath },
    { id: 'aging', run: phaseAging },
    { id: 'births', run: phaseBirths },
    { id: 'storage', run: phaseStorage },
    { id: 'land', run: phaseLand },
    { id: 'summary', run: phaseSummary },
    { id: 'endCheck', run: phaseEndCheck }
  ];

  // Play one year with the given plan. Returns the turn context for the UI.
  HW.endTurn = function (state, plan) {
    if (state.over) return null;
    const ctx = {
      plan: Object.assign(HW.clampPlan(state, plan), { migrate: !!plan.migrate }),
      foodStart: state.food,
      food: { gathered: 0, hunted: 0, eaten: 0, spoiled: 0 },
      deaths: {},
      born: 0,
      comingOfAge: [],
      scoutGain: 0,
      migratedTo: null,
      huntersTaken: new Set(),
      events: []
    };
    for (const phase of HW.TURN_PHASES) phase.run(state, ctx);
    if (!state.over) {
      state.year++;
      state.plan = HW.defaultPlan(state, ctx.plan);
    }
    return ctx;
  };

  // ---------- Save / load (browser storage may be missing) ----------
  HW.save = function (state) {
    try { localStorage.setItem(C.saveKey, JSON.stringify(state)); } catch (e) { /* storage unavailable */ }
  };
  HW.load = function () {
    try {
      const raw = localStorage.getItem(C.saveKey);
      if (!raw) return null;
      const s = JSON.parse(raw);
      return s && s.version === C.version && Array.isArray(s.people) ? s : null;
    } catch (e) { return null; }
  };
  HW.clearSave = function () {
    try { localStorage.removeItem(C.saveKey); } catch (e) { /* ignore */ }
  };
})(window.HW);
