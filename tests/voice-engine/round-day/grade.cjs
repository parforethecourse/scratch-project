'use strict';
// Grades one recap said after "driver 240", "gap wedge 60" on hole 1 (300-yard par 4) against what was meant.
// right: every putt and the score as meant. asked: a yes or no is open and nothing wrong is saved. nothing: hole 1 as before.
// partly: no wrong number, but a putt distance or the score is missing. wrong: any saved number that differs from what was meant.
function grade(h, pending, want) {
  const acts = (h.acts || []).filter(a => a.status === 'counted'), sw = acts.filter(a => a.type !== 'putt'), P = acts.filter(a => a.type === 'putt'), n = 2 + want.length;
  const why = [];
  if (sw.length !== 2 || sw[0].club !== 'Driver' || sw[0].total !== 240 || sw[1].club !== 'Gap Wedge' || sw[1].total !== 60) why.push('shots changed');
  if (sw[1] && sw[1].pinFt != null && sw[1].pinFt !== want[0]) why.push(`wedge to ${sw[1].pinFt} ft`);
  if (P.length > want.length) why.push(`${P.length} putts`);
  P.forEach((p, k) => {
    const eff = p.from ?? (P[k - 1] ? P[k - 1].leave : null);
    if (eff != null && eff !== want[k]) why.push(`putt ${k + 1} from ${eff}`);
    if (p.made === true && k < want.length - 1) why.push(`putt ${k + 1} made`);
    if (p.made === false && k === want.length - 1) why.push(`putt ${k + 1} missed`);
  });
  if (h.score != null && h.score !== n) why.push(`score ${h.score}`);
  if (why.length) return { grade: 'wrong', why: why.join(', ') };
  const lost = want.filter((d, k) => d != null && !(P[k] && (P[k].from ?? (P[k - 1] ? P[k - 1].leave : null)) === d)).length;
  if (h.score === n && P.length === want.length && !lost) return { grade: 'right' };
  if (pending) return { grade: 'asked' };
  if (!P.length && h.score == null) return { grade: 'nothing' };
  return { grade: 'partly', why: `${h.score == null ? 'no score' : 'score ' + h.score}, ${P.length} putts, ${lost} distance${lost === 1 ? '' : 's'} lost` };
}
module.exports = { grade };
