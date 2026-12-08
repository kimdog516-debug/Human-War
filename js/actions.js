/*
 * Player actions. Each action is one entry in HW.ACTIONS:
 *   cost       AP per unit
 *   step       smallest unit the player can assign
 *   max(state, plan)    largest number of units allowed right now
 *   preview(state, n)   expected result text for the UI
 *   resolve(state, n, ctx)  apply the action during the turn
 * Stage 2 adds 'scout' and 'migrate' here without touching the turn code.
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
    return state.people.filter(p => eligible.includes(HW.ageGroup(p.age)) && (!job || p.job === job));
  }

  // People already sent on the other kind of hunt.
  function huntersUsed(plan, skip) {
    return HUNTS.reduce((n, id) => n + (id === skip ? 0 : (plan[id] || 0)), 0);
  }

  // Pick hunters: trained hunters first, then other adults, elders only when needed.
  // `taken` holds people already picked for another hunt this year.
  function pickHunters(state, n, taken, job) {
    const pool = hunterPool(state, job).filter(p => !taken.has(p.id));
    const rank = (p) => (p.job === 'hunter' ? 0 : 2) + (HW.ageGroup(p.age) === 'adult' ? 0 : 1);
    const hunters = RNG.shuffle(pool).sort((a, b) => rank(a) - rank(b)).slice(0, n);
    for (const p of hunters) taken.add(p.id);
    return hunters;
  }

  function huntMax(action, state, plan) {
    const used = HW.planCost(plan, action.id);
    const byAP = Math.floor((HW.actionPoints(state.people) - used) / action.cost + 1e-9);
    const job = HW.huntConfig(state, action.id).onlyJob;
    // Big game takes its people first; small game gets everyone left.
    const byPeople = job ? hunterPool(state, job).length
      : hunterPool(state).length - huntersUsed(plan, action.id);
    const max = Math.max(0, Math.min(byAP, byPeople));
    return max < (action.minUnits || 0) ? 0 : max;
  }

  // How many trained hunters would go if n people were sent (they are picked first).
  function trainedAvailable(state, plan, id) {
    const all = hunterPool(state).filter(p => p.job === 'hunter').length;
    // Big-game parties pick first, so small game gets what is left.
    const before = id === 'smallHunt' ? Math.min(all, plan.bigHunt || 0) : 0;
    return all - before;
  }

  function huntDeaths(state, ctx, hunters, h) {
    for (const p of hunters) {
      let risk = h.deathRate * (p.age >= C.mortality.elderStartAge ? C.actions.elderDeathMultiplier : 1);
      if (p.job === 'hunter') risk *= h.hunterDeathMultiplier;
      if (RNG.chance(risk)) HW.killPerson(state, ctx, p, 'hunting');
    }
  }

  const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

  HW.ACTIONS = {
    gather: {
      id: 'gather',
      label: 'Gather',
      unitLabel: 'AP',
      cost: C.actions.gather.cost,
      step: C.actions.gather.step,
      max(state, plan) {
        const used = HW.planCost(plan, 'gather');
        return Math.max(0, HW.actionPoints(state.people) - used) / this.cost;
      },
      expected(state, n) {
        const g = C.actions.gather;
        return n * g.foodPerAP * g.successRate * HW.modifiers.gatherEfficiency(state);
      },
      describe() {
        const g = C.actions.gather;
        return `${Math.round(g.successRate * 100)}% success, ${g.foodPerAP} food per AP`;
      },
      resolve(state, n, ctx) {
        const g = C.actions.gather;
        const eff = HW.modifiers.gatherEfficiency(state);
        // Roll each half point separately so results feel steady.
        const chunks = Math.round(n / g.step);
        let food = 0, fails = 0;
        for (let i = 0; i < chunks; i++) {
          if (RNG.chance(g.successRate)) food += g.step * g.foodPerAP * eff;
          else fails++;
        }
        ctx.food.gathered += food;
        if (chunks > 0 && fails === chunks) ctx.events.push('The gatherers came back empty-handed.');
      }
    },

    smallHunt: {
      id: 'smallHunt',
      label: 'Hunt small game',
      animal: (state) => HW.huntConfig(state, 'smallHunt').animal,
      unitLabel: 'hunters',
      cost: C.actions.smallHunt.cost,
      step: 1,
      max(state, plan) { return huntMax(this, state, plan); },
      expected(state, n, plan) {
        const h = HW.huntConfig(state, 'smallHunt');
        const pros = Math.min(n, trainedAvailable(state, plan || state.plan, 'smallHunt'));
        const proFood = Math.min(1, h.successRate + h.hunterSuccessAdd) * h.foodPerHunter * h.hunterFoodMultiplier;
        return (pros * proFood + (n - pros) * h.successRate * h.foodPerHunter) * HW.modifiers.huntEfficiency(state);
      },
      describe(state) {
        const h = HW.huntConfig(state, 'smallHunt');
        return `${h.cost} AP each, ${Math.round(h.successRate * 100)}% success, ${h.foodPerHunter} food each, ${HW.pct(h.deathRate)} death risk. Hunters do better.`;
      },
      resolve(state, n, ctx) {
        const h = HW.huntConfig(state, 'smallHunt');
        const eff = HW.modifiers.huntEfficiency(state);
        const hunters = pickHunters(state, n, ctx.huntersTaken);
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
      animal: (state) => HW.huntConfig(state, 'bigHunt').animal,
      unitLabel: 'hunters',
      cost: C.actions.bigHunt.cost,
      step: 1,
      minUnits: C.actions.bigHunt.minHunters,
      max(state, plan) { return huntMax(this, state, plan); },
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
        return `Trained hunters only (you have ${have}, need ${h.minHunters}+). ${h.cost} AP each, ${Math.round(rate * 100)}% success for ${h.food} food, ${HW.pct(h.deathRate)} death risk each`;
      },
      resolve(state, n, ctx) {
        const h = HW.huntConfig(state, 'bigHunt');
        const hunters = pickHunters(state, n, ctx.huntersTaken, h.onlyJob);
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

  // Order the actions are resolved in each turn.
  HW.ACTION_ORDER = ['bigHunt', 'smallHunt', 'gather'];
  // Order the actions are shown in.
  HW.ACTION_DISPLAY = ['gather', 'smallHunt', 'bigHunt'];

  // AP used by every action in the plan except `skip`.
  HW.planCost = function (plan, skip) {
    let used = 0;
    for (const id of HW.ACTION_ORDER) {
      if (id === skip) continue;
      used += (plan[id] || 0) * HW.ACTIONS[id].cost;
    }
    return used;
  };

  // Keep a plan inside the current AP budget (people may have died or aged).
  HW.clampPlan = function (state, plan) {
    const out = {};
    for (const id of HW.ACTION_ORDER) out[id] = 0;
    for (const id of HW.ACTION_ORDER) {
      const a = HW.ACTIONS[id];
      const want = Math.max(0, plan[id] || 0);
      const max = a.max(state, out);
      let n = Math.floor(Math.min(want, max) / a.step + 1e-9) * a.step;
      if (a.minUnits && n < a.minUnits) n = 0;
      out[id] = n;
    }
    return out;
  };

  // Default plan: everyone gathers, no hunters.
  HW.defaultPlan = function (state, prev) {
    const keep = { gather: 0 };
    // Small-game hunters stay assigned; a big-game hunt is a one-off gamble chosen each year.
    keep.smallHunt = prev ? prev.smallHunt || 0 : 0;
    const plan = HW.clampPlan(state, keep);
    plan.gather = Math.floor(HW.ACTIONS.gather.max(state, plan) / HW.ACTIONS.gather.step + 1e-9) * HW.ACTIONS.gather.step;
    return plan;
  };
})(window.HW);
