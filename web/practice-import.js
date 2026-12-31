'use strict';
// Practice Lab: launch monitor files are read by the same reader as the sandbox's Practice tab
// (web/engine/launch-insights.js), Ben 2026-12-31. An SC4 Pro export needs no column mapping: the average row is
// skipped, "--" is "not measured" (the row is kept), R/L are signs, units come from the headers. Every shot is kept.
// Likely misreads and mishits are kept too, tagged by swing type, so the full-swing yardages leave them out.
// Files the reader doesn't recognise still go through the mapping form in web/imports.js.
(function (root) {
  const LI = root.LaunchInsights || (typeof require === 'function' ? require('./engine/launch-insights.js') : null);
  const r1 = (x) => x == null || !Number.isFinite(x) ? undefined : Math.round(x * 10) / 10;
  /** The reader's club to the app's club name ("Driver", "5 Iron", "3 Wood", "4 Hybrid", "PW", "56°"). */
  function appClub(c) {
    const k = c.key; let m;
    if (k === 'DR') return 'Driver';
    if ((m = /^(\d)W$/.exec(k))) return m[1] + ' Wood';
    if ((m = /^(\d)i$/.exec(k))) return m[1] + ' Iron';
    if ((m = /^(\d)H$/.exec(k))) return m[1] + ' Hybrid';
    if (['PW', 'GW', 'SW', 'LW'].includes(k) || /°$/.test(k)) return k;
    return c.name;
  }
  /**
   * @param {string} text the file
   * @param {{name?:string, fullSwing?:boolean}} o
   * @returns {{rows:object[], analysis:object, days:string[], counts:{shots:number, mishits:number, misreads:number, noLaunch:number}}}
   */
  function prepare(text, o = {}) {
    const analysis = LI.analyze(text), days = LI.fileDays(text);
    const tag = new Map();
    for (const s of analysis.misreads) tag.set(s, 'Misread');
    for (const s of analysis.setAside) tag.set(s, 'Mishit');
    for (const c of analysis.clubs) for (const s of c.good) if (c.scattered && s.kind && s.kind !== 'counted') tag.set(s, 'Mishit');
    const rows = [];
    for (const c of analysis.clubs) for (const s of c.shots) {
      const x = { club: appClub(s.club), shots: 1, carry: r1(s.carry), total: r1(s.total), ballSpeed: r1(s.ballSpeed), swingSpeed: r1(s.clubSpeed), spin: r1(s.spin), launch: r1(s.launch), smash: s.smash == null ? undefined : Math.round(s.smash * 100) / 100,
        source: 'SC4 Pro', measurementType: 'individual', originalUnits: { distance: 'yards', speed: 'mph' }, sourceFile: String(o.name || 'launch monitor file'), sourceShotId: s.no };
      const why = tag.get(s);
      if (why) { x.swing = why; x.note = s.why; } else if (o.fullSwing) x.swing = 'Full';
      const day = LI.isoDay(s.date); if (day) x.shotDate = day;
      x.identity = `sc4:${day || ''}|${s.no}|${x.club}|${x.carry}|${x.ballSpeed ?? ''}`;
      for (const k of Object.keys(x)) if (x[k] === undefined) delete x[k];
      rows.push(x);
    }
    rows.sort((a, b) => Number(a.sourceShotId) - Number(b.sourceShotId));
    return { rows, analysis, days, counts: { shots: rows.length, mishits: rows.filter(r => r.swing === 'Mishit').length, misreads: rows.filter(r => r.swing === 'Misread').length, noLaunch: rows.filter(r => r.launch == null).length } };
  }
  const api = { prepare, appClub };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.PracticeImport = api;

  // ---------- the Practice Lab page (only in the app) ----------
  if (typeof root.document === 'undefined' || typeof csvPanel !== 'function' || typeof readCSV !== 'function' || !LI) return;
  const csvPanelV3 = csvPanel, readCSVV3 = readCSV;
  readCSV = async function (e) {
    const actor = localOwner;
    try {
      const file = e.target.files[0]; if (!file) return;
      if (file.size > 2000000) throw Error('Use a CSV below 2 MB.');
      const text = (await file.text()).replace(/^\uFEFF/, '');
      let ready;
      try { ready = prepare(text, { name: file.name }); }
      catch (err) { if (/can't find a/.test(err.message)) return readCSVV3(e); throw err; } // not a launch monitor export: use the mapping form
      const fileKey = await digestText(text);
      if (actor !== localOwner) return;
      csvDraft = { sc4: true, name: file.name, fileKey, text, ...ready }; csvImportPreview = null; render();
    } catch (err) { toast(err.message); }
  };
  const list = (a) => a.length ? `<ul>${a.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : '';
  csvPanel = function () {
    const d = csvDraft;
    if (!d || !d.sc4) return csvPanelV3().replace('<p>Review your launch-monitor export before importing. Confirm the units and choose individual shots or group averages.</p>', '<p>Choose your SC4 Pro export. It is read as it is, with nothing to match by hand. Other launch monitor files open a form to match their columns.</p>');
    const a = d.analysis, hl = LI.highsLows(a), day = d.days.length === 1 ? d.days[0] : null;
    const clubsTable = `<div class="tablewrap"><table><tr><th>Club</th><th>Shots</th><th>Counted</th><th>Typical carry</th><th>Typical total</th></tr>${a.clubs.map(c => `<tr><td>${esc(appClub(c))}</td><td>${c.shots.length}</td><td>${c.counted.length}</td><td>${c.scattered ? 'too scattered' : Math.round(c.carry)}</td><td>${c.scattered || c.total == null ? '—' : Math.round(c.total)}</td></tr>`).join('')}</table></div>`;
    const work = a.workOn.map(w => `<p><b>${esc(w.title)}.</b> ${esc(w.facts.join(' '))} <i>Try this:</i> ${esc(w.tryThis)}</p>`).join('');
    return `<div class="card"><h2>Import SC4 Pro CSV</h2><p>${esc(d.name)} · ${d.counts.shots} shots${d.days.length ? ' · ' + esc(d.days.join(', ')) : ''}. The average row is skipped.</p>
      ${clubsTable}<p><small>Typical = the middle shot of those counted. ${d.counts.mishits} mishits and ${d.counts.misreads} likely misreads are imported but tagged, so they stay out of your club yardages.</small></p>
      ${a.misreads.length ? `<h3>Likely misreads</h3>${list(a.misreads.map(s => `Shot ${s.no}, ${appClub(s.club)}: ${s.why}`))}` : ''}
      ${a.setAside.length ? `<h3>Mishits</h3>${list(a.setAside.map(s => `Shot ${s.no}, ${appClub(s.club)}: ${s.why}`))}` : ''}
      ${a.notes.length ? `<h3>About the monitor</h3>${list(a.notes)}` : ''}
      ${hl.highs.length || hl.lows.length ? `<h3>Highs and lows</h3>${list([...hl.highs, ...hl.lows])}` : ''}
      ${work ? `<h3>To work on</h3>${work}` : ''}
      <form onsubmit="acceptSC4(event)"><div class="formgrid">${select('session', 'Attach to practice session', [['', 'Create new session' + (day ? ' on ' + day : '')], ...recent(data.practiceSessions).map(p => [p.id, p.date + ' · ' + p.title])], currentPractice()?.id || '')}</div>
      <label><input type="checkbox" name="fullSwing" style="display:inline;width:auto;min-height:0"> These were full swings (not part swings), so the counted shots can set my club yardages.</label>
      <div class="actions"><button class="primary">Import ${d.counts.shots} shots</button>${button('Cancel', 'csvDraft=null;render()')}</div></form></div>`;
  };
  root.acceptSC4 = function (e) {
    const f = formData(e), d = csvDraft; if (!d || !d.sc4) return;
    if (data.practiceSessions.some(p => (p.importFiles || []).includes(d.fileKey))) { toast('This exact file has already been imported.'); return; }
    const rows = prepare(d.text, { name: d.name, fullSwing: f.fullSwing === 'on' }).rows, next = Core.clone(data);
    let p = next.practiceSessions.find(p => p.id === f.session);
    if (!p) { p = { id: uid(), date: d.days.length === 1 ? d.days[0] : today(), title: 'SC4 Pro range session', rangeTotal: null, clubReps: {}, drills: [], notes: [], closed: true }; next.practiceSessions.push(p); }
    const seen = new Set(next.practice.filter(r => r.source === 'SC4 Pro' && r.identity).map(r => r.identity));
    let duplicates = 0, added = 0;
    for (const row of rows) {
      if (seen.has(row.identity)) { duplicates++; continue; }
      const { shotDate, ...rest } = row;
      next.practice.push({ ...rest, id: uid(), date: shotDate || p.date, title: 'SC4 Pro import', sessionId: p.id, equipmentId: next.clubs?.find(c => c.name === row.club)?.equipmentId });
      seen.add(row.identity); added++;
    }
    (p.importFiles ??= []).push(d.fileKey);
    try { Core.validateState(next); data = next; csvDraft = null; persist(); toast(`${added} shots imported${duplicates ? `; ${duplicates} already there were skipped` : ''}.`); }
    catch (err) { toast(err.message); }
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
