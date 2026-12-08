/*
 * What the tribe does each year.
 * There are no action points: everyone gathers automatically, except the people
 * the player sends out. Each choosable action is one entry in HW.ACTIONS:
 *   step / minUnits      how the stepper moves
 *   max(state, plan)     most people that can go right now
 *   expected(state, n)   expected food, for the forecast
 *   describe(state, n)   short rules text
 *   resolve(state, n, ctx)  apply it during the turn
 * Stage 2 adds 'scout' (scouts only) and 'migrate' here.
 */
(function (HW) {
  const C = HW.CONFIG;
  const { RNG } = HW;

  const HUNTS = ['bigHunt', 'smallHunt'];

  // Hunt numbers for the current stage: defaults merged with the stage's own animals.
  HW.huntConfig = function (state, id) {
    const stage = HW.currentStage(state);
    return Object.assign({}, C.actions[id], (stage.hunts && stage.hunts[id]) || {});
  };

  function hunterPool(state, job) {
    const eligible = C.actions.hunterGroups;
    return state.people.filter(p => !p.training && eligible.includes(HW.ageGroup(p.age)) && (!job || p.job === job));
  }

  // Order people are picked in: trained hunters, other adults, then elders.
  const rank = (p) => (p.job === 'hunter' ? 0 : 2) + (HW.ageGroup(p.age) === 'adult' ? 0 : 1);

  function pickHunters(state, n, taken, job, random) {
    let pool = hunterPool(state, job).filter(p => !taken.has(p.id));
    if (random) pool = RNG.shuffle(pool);
    const hunters = pool.sort((a, b) => rank(a) - rank(b)).slice(0, n);
    for (const p of hunters) taken.add(p.id);
    return hunters;
  }

  // Who would go with this plan (no randomness), for the forecast.
  HW.planGoers = function (state, plan) {
    const taken = new Set();
    const out = {};
    for (const id of HW.ACTION_ORDER) {
      const h = HW.huntConfig(state, id);
      out[id] = pickHunters(state, plan[id] || 0, taken, h.onlyJob, false);
    }
    out.all = taken;
    return out;
  };

  function huntDeaths(state, ctx, hunters, h) {
    for (const p of hunters) {
      let risk = h.deathRate * (p.age >= C.mortality.elderStartAge ? C.actions.elderDeathMultiplier : 1);
      if (p.job === 'hunter') risk *= h.hunterDeathMultiplier;
      if (RNG.chance(risk)) HW.killPerson(state, ctx, p, 'hunting');
    }
  }

  const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

  // ---------- Gathering: automatic, everyone who stayed home ----------
  HW.gatherWork = (state, away) => state.people.filter(p => !away.has(p.id)).reduce((s, p) => s + HW.personWork(p), 0);
  HW.gatherExpected = (state, plan) => {
    const g = C.actions.gather;
    return HW.gatherWork(state, HW.planGoers(state, plan).all) * g.foodPerWork * g.successRate * HW.modifiers.gatherEfficiency(state);
  };
  HW.resolveGather = function (state, ctx) {
    const g = C.actions.gather;
    const eff = HW.modifiers.gatherEfficiency(state);
    const work = HW.gatherWork(state, ctx.huntersTaken);
    // Roll each half share separately so results feel steady.
    const chunks = Math.round(work / 0.5);
    let food = 0;
    for (let i = 0; i < chunks; i++) if (RNG.chance(g.successRate)) food += 0.5 * g.foodPerWork * eff;
    ctx.food.gathered += food;
  };

  HW.ACTIONS = {
    smallHunt: {
      id: 'smallHunt',
      label: 'Hunt small game',
      unitLabel: 'people',
      animal: (state) => HW.huntConfig(state, 'smallHunt').animal,
      step: 1,
      max(state, plan) {
        return Math.max(0, hunterPool(state).length - Math.min(plan.bigHunt || 0, hunterPool(state, 'hunter').length));
      },
      expected(state, n, plan) {
        const h = HW.huntConfig(state, 'smallHunt');
        const goers = HW.planGoers(state, Object.assign({}, plan || state.plan, { smallHunt: n })).smallHunt;
        let food = 0;
        for (const p of goers) {
          const pro = p.job === 'hunter';
          food += Math.min(1, h.successRate + (pro ? h.hunterSuccessAdd : 0)) * h.foodPerHunter * (pro ? h.hunterFoodMultiplier : 1);
        }
        return food * HW.modifiers.huntEfficiency(state);
      },
      describe(state) {
        const h = HW.huntConfig(state, 'smallHunt');
        return `Adults and elders. ${Math.round(h.successRate * 100)}% success, ${h.foodPerHunter} food each, ${HW.pct(h.deathRate)} death risk. Hunters do better.`;
      },
      resolve(state, n, ctx) {
        const h = HW.huntConfig(state, 'smallHunt');
        const eff = HW.modifiers.huntEfficiency(state);
        const hunters = pickHunters(state, n, ctx.huntersTaken, null, true);
        let food = 0, kills = 0;
        for (const p of hunters) {
          const pro = p.job === 'hunter';
          const rate = pro ? Math.min(1, h.successRate + h.hunterSuccessAdd) : h.successRate;
          if (RNG.chance(rate)) { food += h.foodPerHunter * (pro ? h.hunterFoodMultiplier : 1) * eff; kills++; }
        }
        huntDeaths(state, ctx, hunters, h);
        ctx.food.hunted += food;
        if (hunters.length) {
          ctx.events.push(kills === 0
            ? `Small game: ${plural(hunters.length, 'hunter')} caught no ${h.animal}.`
            : `Small game: ${kills} of ${plural(hunters.length, 'hunter')} caught ${h.animal} (+${HW.fmt(food)} food).`);
        }
      }
    },

    bigHunt: {
      id: 'bigHunt',
      label: 'Hunt big game',
      unitLabel: 'hunters',
      animal: (state) => HW.huntConfig(state, 'bigHunt').animal,
      step: 1,
      minUnits: C.actions.bigHunt.minHunters,
      max(state) {
        const n = hunterPool(state, HW.huntConfig(state, 'bigHunt').onlyJob).length;
        return n < this.minUnits ? 0 : n;
      },
      successRate(state, n) {
        const h = HW.huntConfig(state, 'bigHunt');
        if (n < h.minHunters) return 0;
        return Math.min(h.maxSuccessRate, h.successRate + (n - h.minHunters) * h.successPerExtraHunter);
      },
      expected(state, n) {
        return this.successRate(state, n) * HW.huntConfig(state, 'bigHunt').food * HW.modifiers.huntEfficiency(state);
      },
      describe(state, n) {
        const h = HW.huntConfig(state, 'bigHunt');
        const rate = this.successRate(state, Math.max(n || 0, h.minHunters));
        const have = hunterPool(state, h.onlyJob).length;
        return `Trained hunters only (you have ${have}, need ${h.minHunters}+). ${Math.round(rate * 100)}% success for ${h.food} food, ${HW.pct(h.deathRate)} death risk each.`;
      },
      resolve(state, n, ctx) {
        const h = HW.huntConfig(state, 'bigHunt');
        const hunters = pickHunters(state, n, ctx.huntersTaken, h.onlyJob, true);
        if (hunters.length < h.minHunters) return;
        const win = RNG.chance(this.successRate(state, hunters.length));
        const food = win ? h.food * HW.modifiers.huntEfficiency(state) : 0;
        huntDeaths(state, ctx, hunters, h);
        ctx.food.hunted += food;
        ctx.events.push(win
          ? `Big game: ${plural(hunters.length, 'hunter')} brought down a ${h.animal}! +${HW.fmt(food)} food.`
          : `Big game: ${plural(hunters.length, 'hunter')} chased a ${h.animal} and failed.`);
      }
    }
  };

  // Order the actions are resolved in (big game picks its hunters first).
  HW.ACTION_ORDER = HUNTS;
  // Order they are shown in.
  HW.ACTION_DISPLAY = ['smallHunt', 'bigHunt'];

  // Keep a plan possible (people may have died or aged).
  HW.clampPlan = function (state, plan) {
    const out = {};
    for (const id of HW.ACTION_ORDER) out[id] = 0;
    for (const id of HW.ACTION_ORDER) {
      const a = HW.ACTIONS[id];
      let n = Math.max(0, Math.min(plan[id] || 0, a.max(state, out)));
      if (a.minUnits && n < a.minUnits) n = 0;
      out[id] = n;
    }
    return out;
  };

  // Small-game hunters stay assigned; a big-game hunt is a one-off gamble chosen each year.
  HW.defaultPlan = function (state, prev) {
    return HW.clampPlan(state, { smallHunt: prev ? prev.smallHunt || 0 : 0, bigHunt: 0 });
  };
})(window.HW);
