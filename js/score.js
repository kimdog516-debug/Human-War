/*
 * Score (doc 1-1) and best score, plus the hooks for the CrazyGames SDK.
 */
(function (HW) {
  const C = HW.CONFIG;
  const K = C.score;

  HW.score = function (state) {
    const species = state.fx.merged.length;
    const parts = [
      ['Survivors', state.people.length * K.perPerson],
      ['Species merged or met in exchange', species * K.perSpecies],
      ['Lands reached', state.fx.stagesReached * K.perStage],
      ['Victory', state.won ? K.win : 0],
      ['Speed bonus', state.won ? Math.max(0, (K.fastYears - state.year) * K.perYearUnder) : 0]
    ];
    return { parts, total: parts.reduce((t, [, v]) => t + v, 0) };
  };

  HW.bestScore = function () {
    try { return Number(localStorage.getItem(K.bestKey)) || 0; } catch (e) { return 0; }
  };

  // Called once when a game ends.
  HW.finishGame = function (state) {
    if (state.finalScore != null) return;
    const sc = HW.score(state);
    state.finalScore = sc.total;
    const best = HW.bestScore();
    state.newBest = sc.total > best;
    if (state.newBest) { try { localStorage.setItem(K.bestKey, String(sc.total)); } catch (e) { /* ignore */ } }
    HW.platform.gameplayStop();
    if (state.won) HW.platform.happytime();
  };

  // CrazyGames SDK v3 hooks. They do nothing unless the SDK script is on the page
  // (add it when submitting; see README). Wrapped so a missing SDK never breaks the game.
  const sdk = () => (window.CrazyGames && window.CrazyGames.SDK) || null;
  const call = (fn) => { try { const s = sdk(); if (s) fn(s); } catch (e) { /* ignore */ } };
  HW.platform = {
    init() { call(s => s.init && s.init()); },
    gameplayStart() { call(s => s.game.gameplayStart()); },
    gameplayStop() { call(s => s.game.gameplayStop()); },
    happytime() { call(s => s.game.happytime()); }
  };
})(window.HW);
