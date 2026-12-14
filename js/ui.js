/*
 * Rendering. Reads the game state and draws it; never changes the rules.
 */
(function (HW) {
  const C = HW.CONFIG;
  const $ = (id) => document.getElementById(id);
  const esc = (v) => String(v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const fmt = HW.fmt;
  let shownIds = null;

  // Stable pseudo-random number from a person id, so figures don't jump around.
  function hash(n, salt) {
    let x = (n * 2654435761 + salt * 40503) >>> 0;
    x ^= x >>> 15; x = Math.imul(x, 2246822519) >>> 0; x ^= x >>> 13;
    return (x >>> 0) / 4294967296;
  }

  const SCALE = { infant: 0.45, child: 0.68, adult: 1, elder: 0.95 };

  function drawScene(state) {
    const people = state.people.slice(0, C.ui.maxFiguresInScene);
    const figs = people.map(p => {
      const depth = hash(p.id, 2);                  // 0 = far, 1 = near
      return { p, x: 18 + hash(p.id, 1) * 364, y: 128 + depth * 36, s: (1.0 + depth * 0.55) * SCALE[HW.ageGroup(p.age)] };
    }).sort((a, b) => a.y - b.y);
    const isNew = (id) => shownIds && !shownIds.has(id);
    $('figures').innerHTML = figs.map(f => {
      const g = HW.ageGroup(f.p.age);
      const cls = `${f.p.sex === 'M' ? 'm' : 'f'} ${g}${isNew(f.p.id) ? ' new' : ''}`;
      return `<g class="${cls}" transform="translate(${f.x.toFixed(1)} ${f.y.toFixed(1)}) scale(${f.s.toFixed(2)})"><use href="#fig"/></g>`;
    }).join('');
    shownIds = new Set(state.people.map(p => p.id));
  }

  function stat(label, value, sub, meter, warn) {
    const m = meter == null ? '' :
      `<div class="meter${warn ? ' warn' : ''}"><span style="width:${Math.max(0, Math.min(100, meter * 100)).toFixed(0)}%"></span></div>`;
    return `<div class="stat"><div class="k">${label}</div><div class="v">${value}${sub ? ` <small>${sub}</small>` : ''}</div>${m}</div>`;
  }

  function drawStats(state) {
    const stage = HW.currentStage(state);
    const pop = state.people.length;
    const cap = HW.foodCap(state);
    const need = HW.foodNeed(state);
    $('stats').innerHTML = [
      stat('Population', pop, `/ ${stage.popLimit}`, pop / stage.popLimit, pop >= stage.popLimit),
      stat('Food stored', fmt(state.food), `/ ${fmt(cap)}`, cap ? state.food / cap : 0, state.food < need),
      stat('Food eaten / year', fmt(need)),
      stat('Land yield', `${Math.round(HW.landYield(state) * 100)}%`, state.stageYears > C.land.graceYears ? 'drying' : '', HW.landYield(state), HW.landYield(state) < 0.75)
    ].join('');

    const g = HW.countGroups(state.people);
    const mothers = state.people.filter(p => p.sex === 'F' && HW.fertilityRate(p.age) > 0).length;
    $('groups').innerHTML = [
      ['Infants', g.infant], ['Children', g.child], ['Adults', g.adult], ['Elders', g.elder],
      ['Men', g.male], ['Women', g.female], ['Women of childbearing age', mothers]
    ].map(([k, v]) => `<span>${k} <b>${v}</b></span>`).join('');

    // Jobs and apprentices, each counted on its own.
    const training = (job) => state.people.filter(p => p.training && p.training.job === job).length;
    $('jobCounts').innerHTML = [
      ['Hunters', HW.countJob(state.people, 'hunter'), 'apprentices', training('hunter')],
      ['Scouts', HW.countJob(state.people, 'scout'), 'apprentices', training('scout')],
      ['Shamans', HW.countJob(state.people, 'shaman'), 'apprentices', training('shaman')],
      ['Toolmakers', HW.countJob(state.people, 'toolmaker'), 'apprentices', training('toolmaker')]
    ].map(([k, v, tk, t]) => `<span class="jc"><span class="k">${k}</span><b>${v}</b><small>${tk}: ${t}</small></span>`).join('');
  }

  function drawPlan(state) {
    const plan = state.plan;
    const away = HW.planGoers(state, plan).all;
    const home = state.people.filter(p => !away.has(p.id) && HW.personWork(p) > 0).length;
    const gather = HW.gatherExpected(state, plan);
    const g = C.actions.gather;
    $('apLeft').textContent = `${away.size} away from camp`;

    const gatherRow = `<div class="act">
        <span class="name">Gather<small class="animal">automatic</small></span>
        <div class="stepper"><output>${home}<small>people</small></output></div>
        <span class="desc">Everyone who stays home gathers. ${Math.round(g.successRate * 100)}% success, ${g.foodPerWork} food per adult (children, elders and apprentices less).</span>
        <span class="exp">≈ +${fmt(gather)} food</span>
      </div>`;

    $('actions').innerHTML = gatherRow + HW.ACTION_DISPLAY.map(id => {
      const a = HW.ACTIONS[id];
      const n = plan[id] || 0;
      const next = n === 0 && a.minUnits ? a.minUnits : n + a.step;
      const canAdd = HW.maxFor(state, plan, id) >= next;
      return `<div class="act">
        <span class="name">${a.label}${a.animal ? `<small class="animal">${esc(a.animal(state))}</small>` : ''}</span>
        <div class="stepper">
          <button type="button" data-act="${id}" data-d="-1" aria-label="Less ${a.label}" ${n <= 0 ? 'disabled' : ''}>−</button>
          <output>${fmt(n)}<small>${a.unitLabel}</small></output>
          <button type="button" data-act="${id}" data-d="1" aria-label="More ${a.label}" ${canAdd ? '' : 'disabled'}>+</button>
        </div>
        <span class="desc">${a.describe(state, n)}</span>
        <span class="exp">${a.gainText ? a.gainText(state, n) : `≈ +${fmt(a.expected(state, n))} food`}</span>
      </div>`;
    }).join('');
    drawMigration(state);

    const gain = gather + HW.ACTION_ORDER.reduce((s, id) => s + HW.ACTIONS[id].expected(state, plan[id] || 0), 0);
    const need = HW.foodNeed(state);
    const after = state.food + gain - need;
    $('forecast').innerHTML = `Expected: <b>+${fmt(gain)}</b> found, <b>−${fmt(need)}</b> eaten, about <b>${fmt(Math.max(0, after))}</b> left.` +
      (after < 0 ? ` <span class="bad">Not enough food: people may starve.</span>` : '');
  }

  function drawMigration(state) {
    const m = HW.migrationInfo(state);
    const sc = Math.round(state.scouting);
    const need = m.needs.find(n => n.key === 'scouting');
    $('scoutBar').style.width = `${Math.min(100, sc)}%`;
    $('scoutMark').style.left = need ? `${need.need}%` : '100%';
    $('scoutText').textContent = `${sc}% scouted` + (need ? ` · ${need.need}% needed to move on` : '');
    $('migTitle').textContent = `Migrate to ${m.next.final ? m.next.name : 'the ' + m.next.name}`;
    $('migNeeds').innerHTML = m.needs.map(n =>
      `<li class="${n.met ? 'met' : ''}">${n.met ? '✓' : '○'} ${esc(n.label)} ${n.key === 'scouting' ? `${Math.round(n.have)}% / ${n.need}%` : `${n.have} / ${n.need}`}</li>`).join('');
    $('migRisk').textContent = m.ok
      ? `About ${Math.round(m.death * 100)}% of the tribe may die on the way. Scouting more lowers it (minimum ${Math.round(C.migration.minDeath * 100)}%).`
      : 'Not ready yet.';
    $('migrateBtn').disabled = !m.ok || state.over || state.fx.forcedMigration;
    if (state.fx.forcedMigration) $('migRisk').textContent = `You lost the war: next year the tribe is forced to leave for the ${m.next.name} (about ${Math.round(HW.migrationInfo(state, true).death * 100)}% may die).`;
    // A trained scout reveals the next land.
    const peek = HW.countJob(state.people, 'scout') > 0 && !m.next.final;
    $('migPeek').hidden = !peek;
    if (peek) {
      const h = m.next.hunts || {};
      const sp = Object.values(C.species).filter(x => (x.sizes && x.sizes[m.next.id]) || (x.stages && x.stages.includes(m.next.id))).map(x => x.name);
      const dis = Object.values(C.disasters.list).filter(d => d.stages && d.stages.includes(m.next.id)).map(d => d.name.toLowerCase());
      const cold = C.cold.stages.includes(m.next.id);
      $('migPeek').textContent = `Your scouts report: room for ${m.next.popLimit} people; ${h.smallHunt ? h.smallHunt.animal : 'small game'} and ${h.bigHunt ? h.bigHunt.animal : 'big game'}` +
        (sp.length ? `; ${sp.join(' and ')} live there` : '') + (cold ? '; it is cold' : '') + (dis.length ? `; watch for ${dis.join(' and ')}` : '') + '.';
    }
  }

  // Active conditions: weather, war, alliance, limits.
  function drawStatus(state) {
    const f = state.fx;
    const limit = HW.currentStage(state).popLimit;
    const chips = [];
    if (C.cold.stages.includes(state.stageId)) chips.push(['cold', `Cold land: food use x${HW.modifiers.coldMult(state).toFixed(1)}`]);
    if (f.winter > 0) chips.push(['bad', `Harsh winter: ${f.winter} more year${f.winter > 1 ? 's' : ''}`]);
    if (f.drought > 0) chips.push(['bad', `Drought: gathering halved, ${f.drought} more year${f.drought > 1 ? 's' : ''}`]);
    if (f.encounter && f.encounter.status === 'allied') chips.push(['good', `Alliance with the ${C.species[f.encounter.id].name}: ${C.encounters.allianceTurns - f.encounter.turns} years left`]);
    if (f.encounter && f.encounter.status === 'war') chips.push(['bad', `War with the ${C.species[f.encounter.id].name}: battle ${f.encounter.turns + 1} of ${C.encounters.war.maxTurns}, ${f.encounter.size} of them left`]);
    if (f.fullYears > 0) chips.push(['bad', `At the population limit (${limit}) for ${f.fullYears} year${f.fullYears > 1 ? 's' : ''}. ${C.popLimit.turnsToLose} means collapse.`]);
    if (f.forcedMigration) chips.push(['bad', 'Defeated: the tribe must migrate next year']);
    if (state.people.length > C.jobs.list.shaman.requiredAbovePop && !HW.shamanCount(state)) chips.push(['bad', 'Too big without a shaman: people are leaving']);
    const foreseen = f.schedule.filter(e => e.foreseen);
    for (const e of foreseen) chips.push(['warn', `Foreseen: ${C.disasters.list[e.id].name.toLowerCase()} in ${e.year - state.year} years`]);
    if (f.merged.length) chips.push(['good', `Joined with: ${f.merged.map(id => C.species[id].name).join(', ')}`]);
    $('status').innerHTML = chips.map(([k, t]) => `<span class="chip ${k}">${esc(t)}</span>`).join('');
    $('status').hidden = !chips.length;
  }

  function drawEncounter(state) {
    const enc = state.fx.encounter;
    const box = $('encBox');
    if (!enc) { box.hidden = true; return; }
    box.hidden = false;
    const sp = C.species[enc.id];
    $('encTitle').textContent = sp.exchangeOnly ? `The ${sp.name}` : `${enc.size} ${sp.name}`;
    $('encInfo').textContent = sp.exchangeOnly ? 'They will only trade, not fight or join.'
      : enc.status === 'war' ? `At war. Battle ${enc.turns + 1} of ${C.encounters.war.maxTurns} comes at the end of this year. They started with ${enc.start}.`
      : enc.status === 'allied' ? `Allied for ${C.encounters.allianceTurns - enc.turns} more years. Then you must choose war or merging.`
      : `Each of them fights like ${sp.combat}x one of your adults.` + (sp.fleeChance ? ` They may flee from battle (${Math.round(sp.fleeChance * 100)}%).` : '');
    const opts = enc.status === 'allied' ? [] : HW.encounterOptions(state);
    $('encOpts').innerHTML = opts.map(o =>
      `<button type="button" class="opt" data-enc="${o.id}" ${o.ok && !state.over ? '' : 'disabled'}><b>${esc(o.label)}</b><span>${esc(o.why)}</span></button>`).join('');
  }

  function drawJobs(state) {
    const A = C.jobs.apprentice;
    $('jobsNote').textContent = `Apprentices eat +${fmt(A.extraFood)} food and gather half as much until they turn 15, then keep the job for life.`;
    $('jobs').innerHTML = HW.jobIds().map(id => {
      const j = C.jobs.list[id];
      const s = HW.jobSummary(state, id);
      return `<div class="act job">
        <span class="name">${esc(j.label)}<small class="animal">${s.trained} trained · ${s.training} in training</small></span>
        <div class="stepper">
          <button type="button" data-job="${id}" data-d="-1" aria-label="Stop one ${esc(j.label)} apprentice" ${s.training ? '' : 'disabled'}>−</button>
          <output>${s.training}<small>learning</small></output>
          <button type="button" data-job="${id}" data-d="1" aria-label="Start a ${esc(j.label)} apprentice" ${s.candidates ? '' : 'disabled'}>+</button>
        </div>
        <span class="desc">${esc(j.about)}.</span>
        <span class="exp">${j.minYears} years, start by age ${HW.lastStartAge(id)} · ${s.candidates} can start</span>
      </div>`;
    }).join('') + shamanRow(state);
  }

  function shamanRow(state) {
    const S = C.jobs.list.shaman;
    const n = HW.shamanCount(state);
    const t = HW.shamanTrainees(state);
    const years = HW.shamanYears(state);
    return `<div class="act job">
        <span class="name">Shaman<small class="animal">${n} trained · ${t} in training</small></span>
        <div class="stepper">
          <button type="button" data-shaman="-1" aria-label="Stop one shaman apprentice" ${t ? '' : 'disabled'}>−</button>
          <output>${t}<small>learning</small></output>
          <button type="button" data-shaman="1" aria-label="Start a shaman apprentice" ${HW.canTrainShaman(state) ? '' : 'disabled'}>+</button>
        </div>
        <span class="desc">${esc(S.about)}. Needed once the tribe passes ${S.requiredAbovePop}. At most ${S.max} shamans and apprentices.</span>
        <span class="exp">Chosen from adult members: ${years} years now (${S.yearsFirst} with no shaman, ${S.yearsWithShaman} with one), so start by age ${HW.shamanMinStart(state)}+. Apprentices eat ${S.apprenticeFoodMult}x and find no food · ${HW.shamanCandidates(state).length} can start</span>
      </div>`;
  }

  function drawLog(state) {
    const items = state.log.slice().reverse();
    let latestDone = false;
    $('log').innerHTML = items.map(l => {
      let cls = l.type;
      if (l.type === 'summary' && !latestDone) { cls += ' latest'; latestDone = true; }
      return `<li class="${cls}">${esc(l.text)}</li>`;
    }).join('');
    const last = items.find(l => l.type === 'summary');
    $('news').textContent = last ? last.text : 'Spend your action points, then end the year.';
  }

  function drawRoster(state) {
    const people = state.people.slice().sort((a, b) => b.age - a.age);
    $('rosterTitle').textContent = `Tribe members (${people.length})`;
    const role = (p) => p.job ? HW.jobLabel(p.job)
      : p.training ? `${HW.jobLabel(p.training.job)} apprentice`
      : HW.ageGroup(p.age) === 'infant' ? 'Infant' : HW.ageGroup(p.age) === 'child' ? 'Child' : 'Member';
    $('roster').innerHTML = people.map(p =>
      `<tr><td>${esc(p.name)}</td><td>${p.sex === 'M' ? 'Male' : 'Female'}</td><td class="num">${p.age}</td><td>${esc(role(p))}</td></tr>`
    ).join('');
  }

  HW.render = function (state) {
    $('year').textContent = `Year ${state.year}`;
    $('stage').textContent = HW.currentStage(state).name;
    $('sceneBox').dataset.stage = state.stageId;
    drawScene(state);
    drawStats(state);
    drawStatus(state);
    drawEncounter(state);
    drawPlan(state);
    drawJobs(state);
    drawLog(state);
    drawRoster(state);
    $('endTurnBtn').disabled = state.over;
    $('endTurnBtn').textContent = state.fx.forcedMigration ? 'End year (forced migration)' : 'End year';
  };

  // ---------- Dialog ----------
  HW.dialog = function ({ title, html, buttons }) {
    $('dlgTitle').textContent = title;
    $('dlgBody').innerHTML = html;
    $('dlgBtns').innerHTML = '';
    for (const b of buttons) {
      const el = document.createElement('button');
      el.type = 'button';
      el.className = b.primary ? 'primary' : 'ghost';
      el.textContent = b.label;
      el.addEventListener('click', () => { $('overlay').hidden = true; if (b.onClick) b.onClick(); });
      $('dlgBtns').appendChild(el);
    }
    $('overlay').hidden = false;
    $('dlgBtns').querySelector('button')?.focus();
  };

  HW.gameOverHtml = function (state) {
    const st = state.stats;
    const sc = HW.score(state);
    const best = HW.bestScore();
    return `<p>${esc(state.overReason)}</p>
      <div class="dlg-stats">
        <div><b>${sc.total}</b>${state.newBest ? 'new best score!' : `score (best ${best})`}</div>
        <div><b>${state.year}</b>years</div>
        <div><b>${esc(HW.currentStage(state).name)}</b>last land</div>
        <div><b>${st.peakPop}</b>largest tribe</div>
      </div>
      <table class="score"><tbody>${sc.parts.map(([k, v]) => `<tr><td>${esc(k)}</td><td class="num">${v}</td></tr>`).join('')}</tbody></table>`;
  };
})(window.HW);
