/* Voice engine: what the golfer hears. Every sentence that mentions a score names the hole and
 * the stroke total, so the golfer can catch a wrong hole without looking at the phone. */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else { root.ScratchVoice = root.ScratchVoice || {}; root.ScratchVoice.speech = api; }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  const NAMES = { '-4': 'condor', '-3': 'albatross', '-2': 'eagle', '-1': 'birdie', 0: 'par', 1: 'bogey', 2: 'double bogey', 3: 'triple bogey', 4: 'quadruple bogey' };

  /** @param {number|null|undefined} strokes @param {number|null|undefined} par */
  function resultName(strokes, par) {
    if (strokes === 1) return 'Hole in one';
    if (strokes == null || par == null) return null;
    const d = strokes - par;
    const n = NAMES[d];
    return n ? n[0].toUpperCase() + n.slice(1) : d > 0 ? `${d} over` : `${-d} under`;
  }

  /** "Bogey, 5 on hole 5" / "5 on hole 5" / "Bogey on hole 5, par not known yet" */
  function describe(change) {
    const bits = [];
    if (change.strokes != null) {
      const name = resultName(change.strokes, change.par);
      bits.push(name && change.strokes !== 1 ? `${name}, ${change.strokes} on hole ${change.hole}` : change.strokes === 1 ? `Hole in one on hole ${change.hole}` : `${change.strokes} on hole ${change.hole}`);
    } else if (change.relative != null) {
      const n = NAMES[change.relative] || `${change.relative} over`;
      bits.push(`${n[0].toUpperCase() + n.slice(1)} on hole ${change.hole}, waiting for the par`);
    }
    const stats = [];
    if (change.chips != null) stats.push(`${change.chips} chip${change.chips === 1 ? '' : 's'}`);
    if (change.penalties != null) stats.push(`${change.penalties} penalt${change.penalties === 1 ? 'y' : 'ies'}`);
    // In playing order: full shots, then chips, then putts.
    if (change.shots && change.shots.length) stats.unshift(change.shots.map(describeShot).join(', '));
    if (change.putts != null) stats.push(`${change.putts} putt${change.putts === 1 ? '' : 's'}${describePutts(change.puttLog)}`);
    const add = change.add || {};
    if (add.penalties) stats.push(add.penalties === 1 ? 'penalty' : `${add.penalties} penalties`);
    if (add.chips) stats.push(add.chips === 1 ? 'chip' : `${add.chips} chips`);
    if (add.putts) stats.push(`${add.putts === 1 ? 'putt' : `${add.putts} putts`}${describePutts(add.puttLog)}`);
    if (change.lastShot) stats.push(`${change.lastClub || 'Last shot'}:${describeShot({ ...change.lastShot, club: ' ' }).replace(/\s+/g, ' ').replace(/\s$/, '')}`);
    if (!bits.length && stats.length) return `${cap(stats.join(', '))} on hole ${change.hole}`;
    return bits.concat(stats).join(', ');
  }
  const LIES = { fairway: 'fairway', rough: 'rough', bunker: 'bunker', green: 'on the green', fringe: 'fringe', water: 'water', trees: 'trees', 'cart path': 'cart path', ob: 'out of bounds' };
  const missOf = (s) => s.miss ? (s.lie && s.lie !== 'green' ? ` ${s.miss}` : /long|short/.test(s.miss) ? ` ${s.miss}` : ` missed ${s.miss}`) : s.missed ? ` missed the ${s.missed}` : '';
  /** "driver 230 fairway", "chunked 7 iron short", "sand shot", "wedge on the green, 15 feet". */
  function describeShot(s) {
    const name = s.kind === 'sand' ? (s.club ? `${s.club} from the sand` : 'sand shot') : s.club || 'shot';
    const strike = s.strike ? `${s.strike} ` : '';
    return strike + name + (s.total != null ? ` ${s.total}` : '') + (s.lie ? ` ${LIES[s.lie] || s.lie}` : '') + missOf(s) +
      (s.pinFt != null ? ` ${s.pinFt} feet` : '') + (s.holed ? ' holed' : '') + (s.mulligan ? ' mulligan' : '');
  }
  function describePutts(log) {
    const told = (log || []).filter(p => p.from != null);
    if (!told.length) return '';
    return ', ' + told.map(p => `${p.made === true ? 'made from' : p.made === false ? 'missed from' : 'from'} ${p.from}${p.made === false && p.leave != null ? `, left ${p.leave}` : ''}`).join(', ');
  }
  function describeChip(a) { return describeShot({ ...a, club: a.club ? `with ${a.club}` : ' ' }).replace(/\s+/g, ' ').replace(/\s$/, '').replace(/^(?=\S)/, ' '); }
  /** "Bogey, 5 on hole 5", "5 on hole 5", "Hole in one on hole 3". */
  function result(strokes, par, hole) { return describe({ hole, par, strokes }); }
  function pendingResult(relative, hole) { return describe({ hole, relative }); }
  const cap = s => s ? s[0].toUpperCase() + s.slice(1) : s;

  const say = {
    saved: (changes, next) => (changes.some(c => !c.silent && describe(c)) ? changes.filter(c => !c.silent).map(describe).filter(Boolean).join('. ') + '. Saved.' : '') + (next ? ` Now on hole ${next}.` : ''),
    confirm: (change, requireNumber) => `${describe(change)}?` + (requireNumber ? ` Say yes and the number to save.` : ''),
    confirmMany: (changes) => changes.map(describe).join('. ') + '?',
    askTarget: (what, candidates) => `Which hole was ${what ? 'the ' + what : 'that'} on?` + (candidates && candidates.length === 2 ? ` Hole ${candidates[0]} or hole ${candidates[1]}?` : ''),
    askPlace: (what, hole, next) => `Was ${what} on hole ${hole} or hole ${next}?`,
    askPutts: (said, told, hole) => `I heard ${said} putt${said === 1 ? '' : 's'} but ${told} described. What did you make on hole ${hole}, and how many putts?`,
    askTally: (count, score, hole) => `I count ${count} strokes on hole ${hole}, but heard ${score}. What did you make?`,
    stillCount: (count, hole) => `Not saved. I still have ${count} strokes on hole ${hole}. Say undo to take back what you last told me, or tell me the score.`,
    askCount: (x, hole) => `I already have ${x.have} ${x.have === 1 ? { putts: 'putt', chips: 'chip', penalties: 'penalty' }[x.conflict] : x.conflict} on hole ${hole}. How many ${x.conflict} was it in all?`,
    askResult: (hole) => `What did you make on hole ${hole}?`,
    outOfRange: (hole, holes) => `This card only has ${holes} holes. Which hole did you mean?`,
    notSaved: (why) => `Not saved. ${why}`,
    cancelled: (hole) => `Okay, not saved.${hole ? ` What did you make on hole ${hole}?` : ''}`,
    already: (change) => `Already have ${describe(change)}.`,
    pendingPar: (change) => `${describe(change)}. Saved as ${change.relative === 0 ? 'par' : 'relative to par'} until the par is known.`,
    conflict: (hole) => `Hole ${hole} changed somewhere else. Nothing saved. Say it again to update hole ${hole}.`,
    localFailed: () => `Couldn't save on this phone. Nothing changed. Try again.`
  };

  /** Answer a read-only question from the committed card. */
  function answer(card, hole) {
    const h = card.holeData && card.holeData[hole];
    if (!h || h.score == null) return `No score yet on hole ${hole}.`;
    return `You have ${describe({ hole, strokes: h.score, par: h.par, putts: h.putts })}.`;
  }

  return Object.freeze({ describeShot, describePutts, describeChip, result, pendingResult, resultName, describe, say, answer });
});
