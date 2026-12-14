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

  HW.jobIds = () => Object.keys(C.jobs.list).filter(id => C.jobs.list[id].enabled && !C.jobs.list[id].adultTraining);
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

  // ---------- Shamans: trained from adult members ----------
  // 10 years if the tribe has no shaman, 6 if one already teaches. Training must end at 40 or later,
  // so it starts at 30 (or 34). Apprentices do no food work and eat double.
  const SH = C.jobs.list.shaman;
  const isMember = (p) => !p.job && !p.training && HW.ageGroup(p.age) !== 'child' && HW.ageGroup(p.age) !== 'infant';
  HW.shamanCount = (state) => state.people.filter(p => p.job === 'shaman').length;
  HW.shamanTrainees = (state) => state.people.filter(p => p.training && p.training.job === 'shaman').length;
  HW.shamanYears = (state) => (HW.shamanCount(state) ? SH.yearsWithShaman : SH.yearsFirst);
  HW.shamanMinStart = (state) => SH.minAge - HW.shamanYears(state);
  HW.shamanCandidates = (state) => state.people.filter(p => isMember(p) && p.age >= HW.shamanMinStart(state));
  HW.canTrainShaman = (state) => HW.shamanCount(state) + HW.shamanTrainees(state) < SH.max && HW.shamanCandidates(state).length > 0;

  HW.startShaman = function (state) {
    if (!HW.canTrainShaman(state)) return null;
    // The youngest who can make it: the longest life as a shaman.
    const pick = HW.shamanCandidates(state).sort((a, b) => a.age - b.age)[0];
    const years = HW.shamanYears(state);
    pick.training = { job: 'shaman', since: state.year, years };
    HW.addLog(state, 'event', `${pick.name} (${pick.age}) began ${years} years of training as a shaman.`);
    return pick;
  };

  // Turn phase hooks (called from game.js).
  HW.jobsOnAging = function (state, ctx) {
    const graduates = [];
    for (const p of state.people) {
      if (p.training && p.training.years) {
        if (state.year + 1 - p.training.since >= p.training.years) {
          p.job = p.training.job;
          p.training = null;
          graduates.push(p);
        }
      } else if (p.training && p.age >= 15) {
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
