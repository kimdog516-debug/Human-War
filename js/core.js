/*
 * Core helpers: random numbers, names, people and age groups.
 * No DOM access here, so the rules can be tested outside the browser.
 */
window.HW = window.HW || {};

(function (HW) {
  const C = HW.CONFIG;

  // ---------- Random ----------
  // One place for randomness, so it can be swapped for a seeded RNG later.
  const RNG = {
    next: () => Math.random(),
    chance: (p) => Math.random() < p,
    int: (min, max) => min + Math.floor(Math.random() * (max - min + 1)),
    pick: (arr) => arr[Math.floor(Math.random() * arr.length)],
    shuffle: (arr) => {
      const a = arr.slice();
      for (let i = a.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [a[i], a[j]] = [a[j], a[i]];
      }
      return a;
    }
  };

  // ---------- Names ----------
  const SYL_A = ['A', 'Ba', 'Ka', 'Mo', 'Ne', 'Ti', 'Zu', 'Ro', 'Sa', 'Lu', 'Ki', 'Da', 'O', 'Wa', 'Na', 'E', 'Ju', 'Ya'];
  const SYL_B = ['ma', 'ro', 'ki', 'tu', 'na', 'le', 'si', 'bo', 'ya', 'ru', 'mi', 'ko', 'wa', 'de', 'lo', 'ni'];
  const SYL_END_M = ['', 'k', 'n', 'r', 'to', 'go'];
  const SYL_END_F = ['', 'a', 'i', 'la', 'ya', 'e'];
  function makeName(sex) {
    const end = sex === 'M' ? RNG.pick(SYL_END_M) : RNG.pick(SYL_END_F);
    return RNG.pick(SYL_A) + RNG.pick(SYL_B) + end;
  }

  // ---------- People ----------
  function createPerson(state, sex, age) {
    return {
      id: state.nextId++,
      name: makeName(sex),
      sex,               // 'M' | 'F'
      age,
      job: null,         // set when an apprenticeship ends at 15; never changes
      training: null,    // { job, years } while an apprentice
      born: state.year   // year of birth (or join year for founders)
    };
  }

  function ageGroup(age) {
    for (const g of C.ageGroups) if (age <= g.maxAge) return g.id;
    return C.ageGroups[C.ageGroups.length - 1].id;
  }

  function countGroups(people) {
    const out = { infant: 0, child: 0, adult: 0, elder: 0, male: 0, female: 0, total: people.length };
    for (const p of people) {
      out[ageGroup(p.age)]++;
      out[p.sex === 'M' ? 'male' : 'female']++;
    }
    return out;
  }

  // Per-person values. Jobs and apprenticeships (jobs.js) adjust them.
  const shamanTrainee = (p) => p.training && p.training.job === 'shaman';
  function personWork(p) {
    if (shamanTrainee(p)) return 0;   // shaman apprentices do no food work
    const base = C.work[ageGroup(p.age)] || 0;
    return p.training ? base * C.jobs.apprentice.workMultiplier : base;
  }
  function personFood(p) {
    if (shamanTrainee(p)) return C.food.consumption.adult * C.jobs.list.shaman.apprenticeFoodMult;
    const base = C.food.consumption[ageGroup(p.age)] || 0;
    return p.training ? base + C.jobs.apprentice.extraFood : base;
  }
  function personCombat(p) {
    const job = p.job && C.jobs.list[p.job];
    if (job && job.combat != null && ageGroup(p.age) !== 'elder') return job.combat;
    return C.combat[ageGroup(p.age)] || 0;
  }
  const sum = (people, fn) => people.reduce((s, p) => s + fn(p), 0);

  const combatPower = (people) => sum(people, personCombat) * (1 + HW.toolBonus(people, 'combat'));

  function foodNeed(state) {
    // Stage 2+: cold and alliance multipliers plug in here via HW.modifiers.
    return sum(state.people, personFood) * HW.modifiers.foodConsumption(state);
  }

  const countJob = (people, job) => people.filter(p => p.job === job).length;

  // Toolmaker bonus: +x per toolmaker, capped (doc 2-2, 2-4).
  HW.toolBonus = function (people, kind) {
    const t = C.jobs.list.toolmaker;
    const n = countJob(people, 'toolmaker');
    if (kind === 'combat') return n * t.combatPer;
    return Math.min(t.maxEfficiency, n * t.efficiencyPer);
  };

  function foodCap(state) {
    return state.people.length * C.food.storagePerPerson;
  }

  function deathRate(person) {
    const m = C.mortality;
    const g = ageGroup(person.age);
    let r;
    if (g === 'elder') r = m.elderBase + Math.max(0, person.age - m.elderStartAge) * m.elderPerYearOver40;
    else r = m[g];
    return Math.min(m.max, r);
  }

  function fertilityRate(age) {
    for (const b of C.fertility.bands) if (age >= b.minAge && age <= b.maxAge) return b.rate;
    return 0;
  }

  function currentStage(state) {
    return C.stages.find(s => s.id === state.stageId) || C.stages[0];
  }

  // How much food the land still gives (1 = full), shrinking the longer the tribe stays.
  function landYield(state) {
    const L = C.land;
    const over = Math.max(0, (state.stageYears || 0) - L.graceYears);
    return Math.max(L.minYield, 1 - over * L.declinePerYear);
  }

  // Modifiers that later stages (jobs, cold, alliances, species bonuses) will change.
  // Everything later systems change lives in state.fx (see game.js newGame).
  const fx = (state) => state.fx || {};
  const has = (list, id) => (list || []).includes(id);

  function coldMult(state) {
    const K = C.cold;
    let m = 1;
    if (K.stages.includes(state.stageId)) {
      m = K.mult;
      if (has(fx(state).merged, 'neanderthal')) m = Math.min(m, K.neanderthalMergeMult);
      else if (has(fx(state).defeated, 'neanderthal')) m = Math.min(m, K.neanderthalWarMult);
    }
    const f = fx(state);
    if (f.winter > 0) {
      const W = C.disasters.list.winter;
      let wm = W.mult;
      if (countJob(state.people, 'toolmaker') >= W.toolmakersNeeded) wm = Math.min(wm, W.toolmakerMult);
      if (has(f.merged, 'denisovan')) wm = Math.min(wm, C.speciesBonus.denisovanWinterMult);
      m = Math.max(m, wm);
    }
    return m;
  }

  const shamans = (state) => countJob(state.people, 'shaman');

  HW.modifiers = {
    coldMult,
    foodConsumption: (state) => coldMult(state) * (fx(state).alliance ? C.encounters.allianceFoodMult : 1),
    gatherEfficiency: (state) => (1 + HW.toolBonus(state.people, 'work') + (has(fx(state).merged, 'erectus') ? C.speciesBonus.erectusGather : 0)) *
      landYield(state) * (fx(state).drought > 0 ? C.disasters.list.drought.gatherMult : 1),
    huntEfficiency: (state) => (1 + HW.toolBonus(state.people, 'work')) * landYield(state),
    hunterFoodBonus: (state) => (has(fx(state).merged, 'neanderthal') ? C.speciesBonus.neanderthalHunterFood : 0),
    birthRateBonus: (state) => Math.min(C.jobs.list.shaman.max, shamans(state)) * C.jobs.list.shaman.birthBonus,
    deathRateBonus: (state) => -(Math.min(C.jobs.list.shaman.max, shamans(state)) * C.jobs.list.shaman.deathReduction) -
      (fx(state).alliance ? C.encounters.allianceDeathReduction : 0)
  };

  const round1 = (x) => Math.round(x * 10) / 10;
  const fmt = (x) => {
    const r = round1(x);
    return Number.isInteger(r) ? String(r) : r.toFixed(1);
  };

  const pct = (x) => `${Math.round(x * 1000) / 10}%`;

  Object.assign(HW, {
    pct,
    RNG, makeName, createPerson, ageGroup, countGroups, countJob, personWork, personFood,
    combatPower, foodNeed, foodCap, deathRate, fertilityRate,
    currentStage, landYield, round1, fmt
  });
})(window.HW);
