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
      job: null,         // stage 2: chosen at 15, never changes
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

  // Sum a per-age-group table (action points, food, combat) over people.
  function sumByGroup(people, table) {
    let s = 0;
    for (const p of people) s += table[ageGroup(p.age)] || 0;
    return s;
  }

  const actionPoints = (people) => sumByGroup(people, C.actionPoints);
  const combatPower  = (people) => sumByGroup(people, C.combat);   // jobs/tools add to this in stage 2

  function foodNeed(state) {
    // Stage 2+: cold and alliance multipliers plug in here via HW.modifiers.
    return sumByGroup(state.people, C.food.consumption) * HW.modifiers.foodConsumption(state);
  }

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

  // Modifiers that later stages (jobs, cold, alliances, species bonuses) will change.
  HW.modifiers = {
    foodConsumption: () => 1,
    gatherEfficiency: () => 1,
    huntEfficiency: () => 1,
    birthRateBonus: () => 0,
    deathRateBonus: () => 0
  };

  const round1 = (x) => Math.round(x * 10) / 10;
  const fmt = (x) => {
    const r = round1(x);
    return Number.isInteger(r) ? String(r) : r.toFixed(1);
  };

  Object.assign(HW, {
    RNG, makeName, createPerson, ageGroup, countGroups, sumByGroup,
    actionPoints, combatPower, foodNeed, foodCap, deathRate, fertilityRate,
    currentStage, round1, fmt
  });
})(window.HW);
