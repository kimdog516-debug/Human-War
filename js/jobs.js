/*
 * Jobs and apprentices.
 * Everyone without a job is a plain tribe member (anyone can gather).
 * A child can start an apprenticeship between age 5 and (15 - the job's minYears).
 * Apprentices eat more and work less (see core.js personWork / personFood).
 * At 15 they take the job for life.
 */
(function (HW) {
  const C = HW.CONFIG;
  const A = C.jobs.apprentice;

  HW.jobIds = () => Object.keys(C.jobs.list).filter(id => C.jobs.list[id].enabled);
  HW.jobLabel = (id) => (C.jobs.list[id] ? C.jobs.list[id].label : 'Member');

  // Latest age at which training for this job can still start.
  HW.lastStartAge = (job) => Math.min(A.maxAge, 15 - C.jobs.list[job].minYears);

  HW.canApprentice = (p, job) =>
    !p.job && !p.training && p.age >= A.minAge && p.age <= HW.lastStartAge(job);

  // Start training the oldest child who can still make it (shortest, cheapest apprenticeship).
  HW.startApprentice = function (state, job) {
    const pick = state.people.filter(p => HW.canApprentice(p, job)).sort((a, b) => b.age - a.age)[0];
    if (!pick) return null;
    pick.training = { job, since: state.year };
    HW.addLog(state, 'event', `${pick.name} (${pick.age}) became an apprentice ${HW.jobLabel(job).toLowerCase()}.`);
    return pick;
  };

  // Stop the newest apprentice of a job; their training is lost.
  HW.cancelApprentice = function (state, job) {
    const pick = state.people.filter(p => p.training && p.training.job === job)
      .sort((a, b) => b.training.since - a.training.since || a.age - b.age)[0];
    if (!pick) return null;
    pick.training = null;
    HW.addLog(state, 'event', `${pick.name} stopped training as a ${HW.jobLabel(job).toLowerCase()}.`);
    return pick;
  };

  HW.jobSummary = function (state, job) {
    return {
      trained: state.people.filter(p => p.job === job).length,
      training: state.people.filter(p => p.training && p.training.job === job).length,
      candidates: state.people.filter(p => HW.canApprentice(p, job)).length
    };
  };

  // Turn phase hooks (called from game.js).
  HW.jobsOnAging = function (state, ctx) {
    const graduates = [];
    for (const p of state.people) {
      if (p.training && p.age >= 15) {
        p.job = p.training.job;
        p.training = null;
        graduates.push(p);
      }
    }
    for (const p of graduates) ctx.events.push(`${p.name} finished training and is now a ${HW.jobLabel(p.job).toLowerCase()}.`);
  };

  HW.jobsOnStarvation = function (state, ctx) {
    const quit = [];
    for (const p of state.people) {
      if (p.training && HW.RNG.chance(A.quitChanceOnStarvation)) { p.training = null; quit.push(p.name); }
    }
    if (quit.length) ctx.events.push(`Hunger drove ${quit.join(', ')} to give up ${quit.length > 1 ? 'their apprenticeships' : 'an apprenticeship'}.`);
  };
})(window.HW);
