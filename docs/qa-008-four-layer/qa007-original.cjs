// Every sequence named in docs/QA-007.md (table prose, controls and script), written from that report, not from qa007.test.cjs.
const { run, seed } = require('./harness.cjs');
const b = 'I made a bogey', d = 'I hit my driver', i = 'I hit my nine iron', U = { undo: 1 };
const c = (id, turns, want, o = {}) => ({ id, want, turns: turns.map(t => [t, '=']), ...o });
const L = [
  c('01 driver', [b, 'I made par on hole one', 'no', d], '1:5; 2:D'), c('01 birdie', [b, 'I made par on hole one', 'no', 'I made a birdie'], '1:5; 2:3'),
  c('01 hole 9', [b, 'I made par on hole nine', 'no', d], '1:4; 2:4; 3:4; 4:4; 5:4; 6:4; 7:4; 8:4; 9:5', { cursor: 9, init: seed(8) }),
  c('02 named 2', [i, d, 'I made a bogey on hole two'], '1:9I; 2:5 D'), c('02 named 3', [i, d, 'I made a bogey on hole three'], '1:9I; 2:4; 3:5 D', { init: k => { k.holeData[2].score = 4; } }),
  c('02 putts', [d, 'Two putts', d, 'I made a birdie on hole two'], '1:D p2; 2:3 D'),
  c('03 delayed', [b, i, { text: d, cursorAtCapture: 1 }, 'no'], '1:5; 2:9I'),
  c('04 targeted undo', ['I made a bogey on hole nine', b, { undo: 1, turn: 0 }, d], '1:4; 2:4; 3:4; 4:4; 5:4; 6:4; 7:4; 8:5; 9:D', { cursor: 8, init: seed(7) }),
  ...['The group ahead made par', 'The man ahead made par', 'My team got a bogey', 'I made par that round', 'I made par the first time I played here', 'I can make par', 'Imagine I made par', 'In my previous round I made par', 'I bought a new driver', 'I lost my driver', 'I got a pear', 'I got a pair', 'I got a buggy for the day', 'I got a bird', 'I have 3 would you like one'].map(t => c('05-08 ' + t, [t], '')),
  c('07 after driver', [d, 'I bought a new driver'], '1:D'), c('08 pear for lunch, right', ['I had a pear for lunch', 'right'], ''),
  c('09 think, right', ['I think I made par', 'right'], ''), c('09 occupied overwrite, right', [b, 'I made par on hole one', 'right'], '1:5'), c('09/10 driver twice, right, bogey', [d, d, 'right', b], '1:5 D,D'),
  c('10 not a mulligan', [d, d, 'not a mulligan', b], '1:5 D,D'), c('10 no breakfast ball, it counts', [d, d, 'no breakfast ball, it counts', b], '1:5 D,D'), c('10 one of three', ['I hit driver then took a mulligan with driver then hit my seven iron', b], '1:5 D,D*,7I'),
  c('11 chips', ['I chipped', 'I chipped'], '1:c2'), c('11 two sand-wedge chips, no', ['I chipped with my sand wedge', 'I chipped with my sand wedge', 'no'], '1:SW,SW c2'), c('11 putter', ['I hit my putter', 'I hit my putter'], '1:p2'), c('11 one putt twice (decided)', ['I made one putt', 'I made one putt'], '1:p1'),
  c('11 par+4', ['I chipped'], '1:9I,9I,9I,9I,9I,9I,9I c1', { init: k => { k.holeData[1].shots = Array(7).fill({ club: '9 Iron' }); }, asks: 1 }),
  c('control prescored 2', [b, d], '1:5; 2:4; 3:D', { init: k => { k.holeData[2].score = 4; } }), c('control undo reopens 9', [b, d, U, d], '1:4; 2:4; 3:4; 4:4; 5:4; 6:4; 7:4; 8:4; 9:D', { cursor: 9, init: seed(8) }),
  c('control name 7 in question', [i, d, 'I made par on hole seven'], '1:9I; 7:4 D'), c('control re-tee', [d, d, 'I had to re-tee', b], '1:5 D,D'), c('control breakfast ball', [d, d, 'breakfast ball', b], '1:5 D,D*'),
  c('control undo score, rescore', [d, d, 'breakfast ball', b, U, b], '1:5 D,D*'), c('control undo both', [d, d, 'breakfast ball', b, U, U, b], '1:5 D'), c('control later undo', [d, d, 'breakfast ball', b, 'I made par', U], '1:5 D,D*')
];
(async () => { let bad = 0; for (const s of L) { const r = await run(s), last = r[r.length - 1], ok = last.got === s.want && r.every(x => x.totalsOk) && (s.asks == null || r.filter(x => x.ask).length === s.asks); if (!ok) bad++; console.log(ok ? 'PASS' : 'FAIL', s.id, ok ? '' : `got [${last.got}] want [${s.want}]  ${r.map(x => x.reason).join(' ')}`); } console.log(L.length - bad, 'of', L.length, 'pass'); })();
