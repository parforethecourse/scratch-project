'use strict';
// The AirPods test page (web/engine/airpods-test.html), run in node with a stand-in for the phone: headphone clicks are calls to the
// media session handlers it sets. This checks the page's own logic only. Whether an iPhone delivers the clicks is what Ben's test answers.
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const html = fs.readFileSync(path.join(__dirname, '../../web/engine/airpods-test.html'), 'utf8');
const inline = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]).join('\n');

test('the page touches no saved round and sends nothing anywhere', () => {
  for (const bad of ['localStorage', 'sessionStorage', 'indexedDB', 'store.js', 'engine.js', 'fetch(', 'XMLHttpRequest', 'WebSocket', 'sendBeacon', 'EventSource', 'RTCPeerConnection']) assert.ok(!html.includes(bad), bad);
  assert.deepEqual([...html.matchAll(/<script src="([^"]+)"/g)].map(m => m[1]), ['listen.js?v=1229a']);
});

test('the test sheet is at the top of the page', () => {
  const top = html.indexOf('Test sheet'); assert.ok(top > 0 && top < html.indexOf('id="start"'));
  for (const s of ['Phone in hand, screen on: click, say "driver 240", click.', 'Same, 10 times in a row. How many worked?', 'Bag screen on, phone in the bag, walk 5 minutes, then repeat.', 'Lock the phone, then repeat.', 'Take a call or play music, come back, then repeat.', 'Copy log']) assert.ok(html.includes(s), s);
});

function phone() {
  const els = {}, docEv = {}, winEv = {}, handlers = {}, said = [];
  const el = (id) => els[id] || (els[id] = { id, textContent: '', className: '', value: id === 'loopOn' ? '1' : id === 'session' ? '' : '', disabled: false, style: {}, children: [], scrollTop: 0, scrollHeight: 0,
    classList: { set: new Set(), toggle(c, on) { on ? this.set.add(c) : this.set.delete(c); }, add(c) { this.set.add(c); }, remove(c) { this.set.delete(c); }, contains(c) { return this.set.has(c); } },
    appendChild(c) { this.children.push(c); }, append(...c) { this.children.push(...c); }, addEventListener(k, f) { (this.ev ||= {})[k] = f; }, setAttribute() {}, removeAttribute() {}, focus() {}, select() {}, load() {} });
  const track = () => ({ label: 'AirPods', stop() { this.stopped = true; } });
  class Rec { constructor() { this.lang = ''; } start() { said.push('start'); setTimeout(() => { this.onresult && this.onresult({ results: [Object.assign([{ transcript: 'driver 240' }], { isFinal: true })] }); }, 5); } stop() { setTimeout(() => this.onend && this.onend(), 5); } abort() {} }
  class MR { constructor(s) { this.stream = s; this.mimeType = 'audio/mp4'; } start() {} stop() { this.ondataavailable({ data: { size: 5000 } }); setTimeout(() => this.onstop(), 1); } }
  const ctx = { console, setTimeout, clearTimeout, setInterval, clearInterval, Date, Math, Promise, JSON, Object, Array, String, Number, Set, Map, ArrayBuffer, DataView, Uint8Array,
    Blob: class { constructor(p) { this.size = (p[0] && p[0].size) || 100; } }, URL: { createObjectURL: () => 'blob:x', revokeObjectURL() {} },
    MediaMetadata: class { constructor(o) { Object.assign(this, o); } }, MediaRecorder: MR, webkitSpeechRecognition: Rec,
    Audio: class { constructor() { this.paused = true; } addEventListener() {} setAttribute() {} removeAttribute() {} load() {} play() { this.paused = false; return Promise.resolve(); } pause() { this.paused = true; } },
    AudioContext: class { constructor() { this.state = 'running'; this.currentTime = 0; this.destination = {}; } resume() { return Promise.resolve(); } close() { return Promise.resolve(); }
      createOscillator() { return { frequency: {}, connect: (g) => g, start() {}, stop() {} }; } createGain() { return { gain: { setValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect: () => ({}) }; } },
    navigator: { userAgent: 'node test', mediaSession: { setActionHandler(a, f) { if (a === 'hangup') throw new Error('not supported'); handlers[a] = f; }, set playbackState(v) { this._s = v; } },
      wakeLock: { request: async () => ({ addEventListener() {}, release: async () => {} }) }, mediaDevices: { getUserMedia: async () => { const t = track(); return { getTracks: () => [t], getAudioTracks: () => [t] }; }, addEventListener() {} }, clipboard: { writeText: async (t) => { ctx.copied = t; } } },
    document: { getElementById: el, createElement: () => el('x' + Math.random()), addEventListener: (k, f) => { docEv[k] = f; }, visibilityState: 'visible', execCommand() {} },
    addEventListener: (k, f) => { winEv[k] = f; }, matchMedia: () => ({ matches: false }) };
  ctx.window = ctx; vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(__dirname, '../../web/engine/listen.js'), 'utf8'), ctx);
  vm.runInContext(inline, ctx);
  const logged = () => el('log').children.map(c => c.textContent);
  return { ctx, el, handlers, docEv, said, logged, wait: (ms = 30) => new Promise(r => setTimeout(r, ms)) };
}

test('way A: one click listens, the next stops, and the words are logged with tones', async () => {
  const p = phone(); await p.el('start').onclick(); await p.wait();
  assert.ok(p.handlers.play && p.handlers.pause && p.handlers.togglemicrophone);
  assert.ok(p.logged().some(l => /not supported: hangup/.test(l)));
  p.handlers.play({ action: 'play' }); await p.wait(); p.handlers.pause({ action: 'pause' }); await p.wait(1700);
  const L = p.logged().join('\n');
  for (const s of ['CLICK received: play', 'mic ON (way A', 'tone: listening', 'CLICK received: pause', 'mic OFF (way A', 'WORDS heard: "driver 240"', 'tone: stopped', 'screen wake lock on', 'quiet loop playing']) assert.ok(L.includes(s), s);
});

test('way B: a click records, the next keeps the recording, End test deletes it', async () => {
  const p = phone(); p.el('wayB').onclick(); await p.el('start').onclick(); await p.wait();
  p.handlers.play({}); await p.wait(); p.handlers.pause({}); await p.wait();
  assert.ok(p.logged().some(l => /recording 1 kept/.test(l)));
  p.el('end').onclick(); await p.wait();
  assert.ok(p.logged().some(l => /1 recording deleted/.test(l)) && p.logged().some(l => /test ended/.test(l)));
  p.handlers.play && assert.fail('handlers are taken off at the end');
});

test('a click before Start does nothing, and the log copies', async () => {
  const p = phone(); p.el('click').onclick(); assert.ok(p.logged().some(l => /ignored: test not started/.test(l)));
  p.docEv.visibilitychange(); await p.el('copy').onclick(); assert.ok(/ignored: test not started/.test(p.ctx.copied));
});
