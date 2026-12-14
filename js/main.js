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

  // Test shortcut: open the page with #test-migration to start with the savanna
  // already scouted, so migrating to the Levant can be tried right away.
  function testMigrationGame() {
    const s = HW.newGame();
    s.scouting = 40;
    s.food = 30;
    HW.addLog(s, 'event', 'Test start: the savanna is already 40% scouted. Press "Migrate this year" to try moving to the Levant.');
    return s;
  }

  function start(saved) {
    if (location.hash === '#test-migration') {
      state = testMigrationGame();
      history.replaceState(null, '', location.pathname + location.search);
    } else {
      state = (saved && saved.people && saved.version === HW.CONFIG.version) ? saved : (HW.load() || HW.newGame());
    }
    state.plan = HW.clampPlan(state, state.plan || HW.defaultPlan(state));
    if (window.claude?.hot?.snapshot) window.claude.hot.snapshot(() => state);
    commit();
    HW.platform.init();
    if (state.over) showGameOver(); else HW.platform.gameplayStart();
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
    state.plan = HW.clampPlan(state, plan);
    commit();
  }

  function newGame() {
    HW.clearSave();
    state = HW.newGame();
    commit();
    HW.platform.gameplayStart();
  }

  function showGameOver() {
    HW.dialog({
      title: state.won ? 'Victory!' : 'Game over',
      html: HW.gameOverHtml(state),
      buttons: [{ label: 'Play again', primary: true, onClick: newGame }]
    });
  }

  $('encOpts').addEventListener('click', (e) => {
    const b = e.target.closest('button[data-enc]');
    if (!b || b.disabled || state.over) return;
    const msg = HW.chooseEncounter(state, b.dataset.enc);
    state.plan = HW.defaultPlan(state, state.plan);
    commit();
    if (msg) popup(msg.title, `<p>${msg.text}</p><p><b>${msg.bonus}</b></p>`);
  });

  $('jobs').addEventListener('click', (e) => {
    const b = e.target.closest('button[data-shaman]');
    if (!b || b.disabled || state.over) return;
    if (Number(b.dataset.shaman) > 0) HW.startShaman(state); else HW.cancelApprentice(state, 'shaman');
    state.plan = HW.defaultPlan(state, state.plan);   // the apprentice no longer works
    commit();
  });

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

  // Show dialogs one after another.
  const queue = [];
  function showNext() {
    const d = queue.shift();
    if (!d) return;
    HW.dialog({ title: d.title, html: d.html, buttons: [{ label: d.button || 'OK', primary: true, onClick: () => { if (d.after) d.after(); showNext(); } }] });
  }
  function popup(title, html, after) { queue.push({ title, html, after }); if (queue.length === 1 && $('overlay').hidden) showNext(); }

  function playYear(plan) {
    if (state.over) return;
    const ctx = HW.endTurn(state, plan);
    commit();
    for (const p of ctx.popups) {
      if (p.kind === 'message') popup(p.title, `<p>${p.text}</p>`);
      if (p.kind === 'encounter' && state.fx.encounter) {
        const sp = HW.CONFIG.species[state.fx.encounter.id];
        popup(`You met the ${sp.name}`, `<p>${sp.exchangeOnly ? 'They are willing to trade knowledge.' : 'Choose what to do in the panel at the top: war, alliance, merging or keeping away.'}</p>`);
      }
    }
    if (state.over) popup(state.won ? 'Victory!' : 'Game over', HW.gameOverHtml(state), newGame);
  }

  $('plan').addEventListener('submit', (e) => {
    e.preventDefault();
    playYear(state.plan);
  });

  $('migrateBtn').addEventListener('click', () => {
    const m = HW.migrationInfo(state);
    if (!m.ok) return;
    HW.dialog({
      title: `Migrate to ${m.next.final ? m.next.name : 'the ' + m.next.name}?`,
      html: `<p>The whole tribe leaves this year: no hunting or gathering, and about <b>${Math.round(m.death * 100)}%</b> of your people may die on the journey.</p>` +
        (m.next.final ? '' : `<p>Scouting starts again from 0% in the new land.</p>`),
      buttons: [{ label: 'Stay' }, { label: 'Migrate', primary: true, onClick: () => playYear(Object.assign({}, state.plan, { migrate: true })) }]
    });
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
