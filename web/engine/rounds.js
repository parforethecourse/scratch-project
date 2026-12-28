/* Voice engine sandbox: courses to play, and rounds that survive the page being reloaded. */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else { root.ScratchVoice = root.ScratchVoice || {}; root.ScratchVoice.rounds = api; }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  // Lake Junaluska: par and yards as listed by GolfPass and GolfLink (read 2026-12-27). A third site agrees on every par, not on every yardage.
  const COURSES = {
    junaluska: { name: 'Lake Junaluska', pars: [4, 3, 4, 5, 3, 4, 5, 4, 3, 4, 3, 5, 3, 4, 3, 4, 3, 4], tees: {
      Blue: [306, 177, 298, 475, 148, 375, 485, 346, 164, 366, 110, 485, 200, 290, 101, 290, 185, 307],
      White: [300, 172, 290, 460, 140, 362, 470, 327, 139, 356, 105, 469, 175, 280, 94, 280, 170, 299],
      Gold: [290, 125, 276, 402, 92, 245, 385, 264, 125, 296, 75, 388, 145, 270, 78, 270, 140, 287],
      Red: [280, 120, 266, 392, 85, 235, 375, 254, 120, 281, 65, 318, 130, 202, 63, 260, 135, 277] } },
    practice: { name: 'Practice (made-up 9 holes)', practice: true, pars: [4, 4, 3, 5, 4, 4, 3, 4, 5], tees: {} }
  };
  const KEY = 'scratch.voice-engine.sandbox-rounds';

  /** A new card for a course. With a tee the holes carry their length, so "I'm 85 yards out" tells how far the drive went. */
  function card(R, owner, roundId, courseId, tee, start = 1) {
    const c = COURSES[courseId], yards = c.tees[tee];
    const out = R.newCard({ owner, roundId, holes: c.pars.length, pars: Object.fromEntries(c.pars.map((p, i) => [i + 1, p])), cursor: start });
    if (yards) yards.forEach((y, i) => { out.holeData[i + 1].yards = y; });
    return out;
  }
  /** Which rounds are on this phone, and which one is open. */
  function list(storage) {
    let d; try { d = JSON.parse(storage.getItem(KEY)); } catch (_) { d = null; }
    d = d && Array.isArray(d.rounds) ? d : { open: null, rounds: [] };
    const save = () => storage.setItem(KEY, JSON.stringify(d));
    return { get open() { return d.rounds.find(r => r.id === d.open) || null; }, all: () => d.rounds.slice(), add(r) { d.rounds.push(r); d.open = r.id; save(); }, remove(id) { d.rounds = d.rounds.filter(r => r.id !== id); if (d.open === id) d.open = d.rounds.length ? d.rounds[d.rounds.length - 1].id : null; save(); } };
  }
  return Object.freeze({ COURSES, card, list });
});
