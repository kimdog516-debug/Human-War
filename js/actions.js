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

  function hunterPool(state) {
    const eligible = C.actions.hunt.eligibleGroups;
    return state.people.filter(p => eligible.includes(HW.ageGroup(p.age)));
  }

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

    hunt: {
      id: 'hunt',
      label: 'Hunt',
      unitLabel: 'hunters',
      cost: C.actions.hunt.cost,
      step: 1,
      max(state, plan) {
        const used = HW.planCost(plan, 'hunt');
        const byAP = Math.floor((HW.actionPoints(state.people) - used) / this.cost + 1e-9);
        return Math.max(0, Math.min(byAP, hunterPool(state).length));
      },
      expected(state, n) {
        const h = C.actions.hunt;
        return n * h.foodPerHunter * h.successRate * HW.modifiers.huntEfficiency(state);
      },
      describe() {
        const h = C.actions.hunt;
        return `${h.cost} AP each, ${Math.round(h.successRate * 100)}% success, ${h.foodPerHunter} food, ${Math.round(h.deathRate * 100)}% death risk`;
      },
      resolve(state, n, ctx) {
        const h = C.actions.hunt;
        const eff = HW.modifiers.huntEfficiency(state);
        // Adults go first; elders only when there are not enough adults.
        const pool = hunterPool(state);
        const adults = RNG.shuffle(pool.filter(p => HW.ageGroup(p.age) === 'adult'));
        const elders = RNG.shuffle(pool.filter(p => HW.ageGroup(p.age) !== 'adult'));
        const hunters = adults.concat(elders).slice(0, n);
        let food = 0, successes = 0;
        for (const p of hunters) {
          if (RNG.chance(h.successRate)) { food += h.foodPerHunter * eff; successes++; }
          const risk = h.deathRate * (p.age >= C.mortality.elderStartAge ? h.elderDeathMultiplier : 1);
          if (RNG.chance(risk)) HW.killPerson(state, ctx, p, 'hunting');
        }
        ctx.food.hunted += food;
        if (hunters.length) {
          ctx.events.push(successes === 0
            ? `The hunt failed: ${hunters.length} hunter${hunters.length > 1 ? 's' : ''} brought nothing back.`
            : `Hunt: ${successes} of ${hunters.length} hunters made a kill (+${HW.fmt(food)} food).`);
        }
      }
    }
  };

  // Order the actions are resolved in each turn.
  HW.ACTION_ORDER = ['hunt', 'gather'];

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
      out[id] = Math.floor(Math.min(want, max) / a.step + 1e-9) * a.step;
    }
    return out;
  };

  // Default plan: everyone gathers, no hunters.
  HW.defaultPlan = function (state, prev) {
    const plan = HW.clampPlan(state, { hunt: prev ? prev.hunt : 0, gather: 0 });
    plan.gather = Math.floor(HW.ACTIONS.gather.max(state, plan) / HW.ACTIONS.gather.step + 1e-9) * HW.ACTIONS.gather.step;
    return plan;
  };
})(window.HW);
