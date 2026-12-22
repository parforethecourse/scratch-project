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
