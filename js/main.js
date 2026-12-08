/*
 * Boot and input handling.
 */
(function (HW) {
  const $ = (id) => document.getElementById(id);
  let state;

  function commit() {
    HW.save(state);
    HW.render(state);
  }

  function start(saved) {
    state = (saved && saved.people && saved.version === HW.CONFIG.version) ? saved : (HW.load() || HW.newGame());
    state.plan = HW.clampPlan(state, state.plan || HW.defaultPlan(state));
    if (window.claude?.hot?.snapshot) window.claude.hot.snapshot(() => state);
    commit();
    if (state.over) showGameOver();
  }

  function changeAction(id, dir) {
    const a = HW.ACTIONS[id];
    const plan = Object.assign({}, state.plan);
    const before = plan[id] || 0;
    let after = before + dir * a.step;
    // Big-game parties jump straight between 0 and the minimum size.
    if (a.minUnits) {
      if (dir > 0 && before < a.minUnits) after = a.minUnits;
      if (dir < 0 && after < a.minUnits) after = 0;
    }
    plan[id] = Math.max(0, after);
    const change = plan[id] - before;
    // Taking AP for another action frees it from gathering first.
    if (dir > 0 && id !== 'gather') {
      const total = HW.actionPoints(state.people);
      const over = HW.planCost(plan) - total;
      if (over > 0) plan.gather = Math.max(0, plan.gather - Math.ceil(over / HW.ACTIONS.gather.step) * HW.ACTIONS.gather.step);
    }
    // Giving AP back to the pool puts it into gathering.
    if (dir < 0 && id !== 'gather') {
      plan.gather = (plan.gather || 0) - a.cost * change;
    }
    state.plan = HW.clampPlan(state, plan);
    commit();
  }

  function newGame() {
    HW.clearSave();
    state = HW.newGame();
    commit();
  }

  function showGameOver() {
    HW.dialog({
      title: 'Game over',
      html: HW.gameOverHtml(state),
      buttons: [{ label: 'Play again', primary: true, onClick: newGame }]
    });
  }

  $('actions').addEventListener('click', (e) => {
    const b = e.target.closest('button[data-act]');
    if (b && !b.disabled) changeAction(b.dataset.act, Number(b.dataset.d));
  });

  $('jobs').addEventListener('click', (e) => {
    const b = e.target.closest('button[data-job]');
    if (!b || b.disabled || state.over) return;
    if (Number(b.dataset.d) > 0) HW.startApprentice(state, b.dataset.job);
    else HW.cancelApprentice(state, b.dataset.job);
    // Apprentices work less, so the plan may no longer fit.
    state.plan = HW.defaultPlan(state, state.plan);
    commit();
  });

  $('plan').addEventListener('submit', (e) => {
    e.preventDefault();
    if (state.over) return;
    HW.endTurn(state, state.plan);
    commit();
    if (state.over) showGameOver();
  });

  $('newGameBtn').addEventListener('click', () => {
    HW.dialog({
      title: 'Start a new game?',
      html: '<p>Your current tribe will be lost.</p>',
      buttons: [{ label: 'Cancel' }, { label: 'New game', primary: true, onClick: newGame }]
    });
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !$('overlay').hidden && !state.over) $('overlay').hidden = true;
  });

  if (window.claude?.hot?.ready) window.claude.hot.ready(start);
  else start(window.claude?.hot?.data ?? null);
})(window.HW);
