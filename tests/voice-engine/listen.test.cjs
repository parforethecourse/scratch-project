// The mic must survive a pause: phones stop recognition after a short silence, and a recap has pauses in it.
const test = require('node:test'), assert = require('node:assert/strict');
const { capture, join } = require('../../web/engine/listen.js');

function rig(opts = {}) {
  let now = 0, timers = [], id = 0; const recs = [], out = { text: null, ended: 0, error: null };
  const setTimer = (f, ms) => { timers.push({ id: ++id, at: now + ms, f }); return id; };
  const clearTimer = (t) => { timers = timers.filter(x => x.id !== t); };
  const tick = (ms) => { const end = now + ms; for (;;) { const t = timers.filter(x => x.at <= end).sort((a, b) => a.at - b.at)[0]; if (!t) break; timers = timers.filter(x => x !== t); now = t.at; t.f(); } now = end; };
  const create = () => { const r = { start() { r.on = true; }, stop() { r.on = false; r.onend(); }, abort() { r.on = false; } }; recs.push(r); return r; };
  const c = capture({ create, setTimer, clearTimer, onText: t => { out.text = t; }, onEnd: () => { out.ended++; }, onError: e => { out.error = e; }, ...opts });
  const say = (...parts) => recs.at(-1).onresult({ results: parts.map(p => Object.assign([{ transcript: p.replace(/~$/, '') }], { isFinal: !p.endsWith('~') })) });
  return { c, recs, out, tick, say, stopItself: () => recs.at(-1).onend() };
}

test('a pause that makes the phone stop does not end the memo; the tap does', () => {
  const r = rig();
  r.say('got a bogey there'); r.stopItself(); r.tick(300);
  assert.equal(r.recs.length, 2); assert.equal(r.out.text, null);
  r.say('hit my driver 230 fairway', ' then my 6 iron~'); r.tick(20000);
  assert.equal(r.out.text, null, 'a long pause does not finish a tapped memo');
  r.c.finish();
  assert.equal(r.out.text, 'got a bogey there hit my driver 230 fairway then my 6 iron');
});

test('silent restarts and "no-speech" are pauses, not errors', () => {
  const r = rig();
  for (let k = 0; k < 5; k++) { r.recs.at(-1).onerror({ error: 'no-speech' }); r.stopItself(); r.tick(200); }
  r.say('par'); r.c.finish();
  assert.equal(r.out.text, 'par'); assert.equal(r.out.error, null);
});

test('an answer ends by itself after a quiet moment; nothing heard ends quietly', () => {
  const r = rig({ silenceMs: 1200 }); r.say('yes'); r.tick(1300); assert.equal(r.out.text, 'yes');
  const q = rig({ maxMs: 5000 }); q.tick(6000); assert.equal(q.out.text, null); assert.equal(q.out.ended, 1);
});

test('permission errors stop at once and keep nothing running', () => {
  const r = rig(); r.recs[0].onerror({ error: 'not-allowed' }); r.stopItself(); r.tick(5000);
  assert.equal(r.out.error, 'not-allowed'); assert.equal(r.recs.length, 1);
});

test('Android repeats the phrase so far in each piece: it is kept once', () => {
  assert.equal(join(['hit my', 'hit my driver', 'hit my driver 230 fairway', 'two putts']), 'hit my driver 230 fairway two putts');
  assert.equal(join(['7 iron', '7 iron on the green']), '7 iron on the green');
});

// QA-009 mic boundary: each trace, and the card its text produces.
const E = require('./qa009/harness.cjs');
const traces = {
  'same run, cumulative finals': [r => { r.say('driver'); r.say('driver', 'driver 240'); r.c.finish(); }, '1 Driver 240 @1'],
  'restart hands back the memo so far': [r => { r.say('I hit driver'); r.stopItself(); r.tick(200); r.say('I hit driver 240'); r.c.finish(); }, '1 Driver 240 @1'],
  'two chips said the same way': [r => { r.say('I chipped'); r.say('I chipped', 'I chipped'); r.c.finish(); }, '1 C2 @1'],
  'two chips either side of a restart': [r => { r.say('I chipped'); r.stopItself(); r.tick(200); r.say('I chipped'); r.c.finish(); }, '1 C2 @1'],
  'normal restart between clubs': [r => { r.say('driver'); r.stopItself(); r.tick(200); r.say('nine iron'); r.c.finish(); }, '1 Driver, 9 Iron @1'],
  'done with words still interim': [r => { r.say('driver 240~'); r.c.finish(); }, '1 Driver 240 @1'],
  'done between runs': [r => { r.say('driver'); r.stopItself(); r.c.finish(); r.tick(2000); }, '1 Driver @1'],
};
for (const [name, [play, want]] of Object.entries(traces)) test('mic: ' + name, async () => { const r = rig(); play(r); assert.equal(await E.card([r.out.text]), want); });

test('mic: a final that comes after Done is waited for, and one that comes later still is handed over', async () => {
  const slow = (r) => { r.recs[0].stop = () => {}; r.say('I hit~'); r.c.finish(); };
  const a = rig(); slow(a); a.tick(2500); assert.equal(a.out.text, null, 'words are still being finished');
  a.say('I hit driver'); a.stopItself(); assert.equal(await E.card([a.out.text]), '1 Driver @1');
  let late = null; const b = rig({ onLate: t => { late = t; } }); slow(b); b.tick(7000); assert.equal(b.out.text, 'I hit');
  b.say('I hit driver'); assert.equal(late, 'I hit driver');
  const c = rig({ onLate: t => { late = t; } }); late = null; slow(c); c.c.cancel(); c.say('I hit driver'); assert.equal(late, null, 'a cancelled memo stays cancelled');
});

test("the phone's second choices are handed over with the text", () => {
  const got = []; let r; const { capture } = require('../../web/engine/listen.js');
  const c = capture({ create: () => (r = { start() {}, stop() { r.onend(); } }), onText: (t, alts) => got.push(t, alts), setTimer: () => 0, clearTimer() {} });
  assert.equal(r.maxAlternatives, 5);
  r.onresult({ results: [Object.assign([{ transcript: 'evan iron' }, { transcript: 'seven iron' }], { isFinal: true }), Object.assign([{ transcript: '150' }], { isFinal: true })] });
  c.finish(); assert.deepEqual(got, ['evan iron 150', ['seven iron 150']]);
});
