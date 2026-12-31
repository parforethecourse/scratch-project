'use strict';
// A made-up SC4 Pro export. No real shots: every number comes from a seeded generator, shaped like the real file
// (header and units as the SC4 Pro writes them, an average row first, "--" when launch angle was not read,
// R/L on side numbers, and launch direction that never reads past 11.1 degrees, as Ben's export showed).
// Planted on purpose: one duplicate row, one total shorter than its carry, one club speed read far too low,
// two thin and fat shots at normal swing speed (mishits, not misreads), and a scattered sand wedge.
function rng(seed) { let x = seed >>> 0; return () => { x ^= x << 13; x >>>= 0; x ^= x >> 17; x ^= x << 5; x >>>= 0; return x / 4294967296; }; }
const HEADER = 'No.,CLUB,DATE,EQ,CARRY yd,TOTAL yd,SIDE CARRY yd,SIDE TOTAL yd,CLUB SPEED mph,BALL SPEED mph,LAUNCH ANGLE deg,LAUNCH DIRECTION deg,SMASH FACTOR,APEX ft,SPIN rpm,SPIN AXIS deg,BACK SPIN rpm,SIDE SPIN rpm';
const CLUBS = [ // label, shots, carry, roll, club speed, smash, launch, spin
  ['DR - ', 14, 225, 22, 95, 1.42, 12, 2900], ['7i - ', 12, 140, 14, 80, 1.3, 16, 6200], ['PW - ', 10, 112, 8, 74, 1.2, 21, 8200], ['SW - ', 10, 80, 4, 66, 1.05, 30, 9200]];
function sample({ date = '2026-12-29', seed = 7 } = {}) {
  const r = rng(seed), g = (m, sd) => m + (r() + r() + r() - 1.5) * sd, f1 = (x) => (Math.round(x * 10) / 10).toFixed(1), side = (x) => (x < 0 ? 'L ' : 'R ') + f1(Math.abs(x));
  const rows = []; let n = 0;
  for (const [label, count, carry, roll, cs, smash, launch, spin] of CLUBS) for (let i = 0; i < count; i++) {
    n++;
    const scatter = label.startsWith('SW') ? 0.6 : 0.04;
    let c = g(carry, carry * scatter), clubSpeed = g(cs, 2), ball = clubSpeed * g(smash, 0.02), la = g(launch, label.startsWith('SW') ? 16 : 1.5), dir = Math.min(11.1, Math.abs(g(7, 4)));
    if (n % 3 === 0) dir = 11.1; // the cap
    let total = c + g(roll, 2), laCell = n % 9 === 4 ? '--' : f1(la);
    if (label.startsWith('7i') && i === 3) { c = carry * 0.6; total = c + 10; la = 4; laCell = f1(la); } // thinned, full speed: a mishit
    if (label.startsWith('PW') && i === 5) { c = carry * 0.55; total = c + 3; } // fatted, full speed: a mishit
    if (label.startsWith('DR') && i === 6) { total = c - 15; } // total shorter than carry: a misread
    if (label.startsWith('7i') && i === 8) { clubSpeed = 48; ball = 102; } // club speed read far too low: a misread
    rows.push([n, label, date, 'X', f1(c), f1(total), side(dir * 2.2), side(dir * 2.5), f1(clubSpeed), f1(ball), laCell, side(dir), f1(ball / clubSpeed), f1(g(60, 8)), f1(g(spin, 300)), f1(g(5, 3)), f1(g(spin, 300)), f1(g(400, 100))]);
    if (label.startsWith('PW') && i === 2) { const dup = [...rows[rows.length - 1]]; dup[0] = ++n; rows.push(dup); } // the same shot twice
  }
  const num = (k) => rows.map(x => Number(String(x[k]).replace(/^[RL] /, ''))).filter(Number.isFinite), avg = (k) => f1(num(k).reduce((a, b) => a + b, 0) / num(k).length);
  const average = ['avg', ' ', ' ', ' ', avg(4), avg(5), avg(6), avg(7), avg(8), avg(9), avg(10), avg(11), avg(12), avg(13), avg(14), avg(15), avg(16), avg(17)];
  return '\uFEFF' + [HEADER, average.join(','), ...rows.map(x => x.join(','))].join('\r\n') + '\r\n';
}
module.exports = { sample, HEADER };
