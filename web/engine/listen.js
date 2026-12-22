/* Voice engine: microphone capture that survives pauses (Ben, 2026-12-22).
 *
 * Phones end speech recognition after a short silence, so a recap with a pause to think was cut off. capture() keeps
 * one memo open across those stops: it restarts the recogniser and joins what each run heard, until the golfer taps
 * again (finish()), or until `silenceMs` passes with nothing new when that is set (hands-free and answers).
 * No timers or browser globals are assumed, so the same code runs in tests.
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else { root.ScratchVoice = root.ScratchVoice || {}; root.ScratchVoice.listen = api; }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  const clean = (s) => String(s || '').replace(/\s+/g, ' ').trim();

  /** Join final pieces. Android repeats the whole phrase so far in each new piece: keep the longest, once. */
  function join(pieces) {
    const out = [];
    for (const raw of pieces) {
      const p = clean(raw); if (!p) continue;
      const last = out[out.length - 1];
      if (last && (p.toLowerCase() + ' ').startsWith(last.toLowerCase() + ' ') && last.includes(' ')) out[out.length - 1] = p;
      else out.push(p);
    }
    return out.join(' ');
  }

  /**
   * @param {{create:()=>any, onText:(text:string)=>void, onPartial?:(text:string)=>void, onError?:(code:string)=>void,
   *   onEnd?:()=>void, silenceMs?:number|null, maxMs?:number, setTimer?:(f:()=>void,ms:number)=>any, clearTimer?:(t:any)=>void}} o
   */
  function capture(o) {
    const setTimer = o.setTimer || ((f, ms) => setTimeout(f, ms)), clearTimer = o.clearTimer || ((t) => clearTimeout(t));
    const runs = []; // finals of each finished recogniser run
    let live = [], interim = '', rec = null, stopping = false, done = false, quiet = null, limit = null, quick = 0;
    const text = (withInterim) => clean([...runs, join(live), withInterim ? interim : ''].filter(Boolean).join(' '));

    function close(error) {
      if (done) return; done = true;
      if (quiet) clearTimer(quiet); if (limit) clearTimer(limit);
      // Words still marked interim when the golfer taps are words they said: keep them.
      const heard = text(true);
      if (error) { if (o.onError) o.onError(error); }
      if (heard) o.onText(heard); else if (o.onEnd) o.onEnd();
    }
    function finish() { if (done || stopping) return; stopping = true; try { rec.stop(); } catch (_) { close(); return; } setTimer(() => close(), 1500); }
    function bump() { if (o.silenceMs == null) return; if (quiet) clearTimer(quiet); quiet = setTimer(finish, o.silenceMs); }

    function run() {
      rec = o.create(); rec.continuous = true; rec.interimResults = true;
      let got = false;
      rec.onresult = (e) => {
        got = true; quick = 0; live = []; interim = '';
        for (let i = 0; i < e.results.length; i++) { const t = e.results[i][0].transcript; if (e.results[i].isFinal) live.push(t); else interim += ' ' + t; }
        interim = clean(interim); bump(); if (o.onPartial) o.onPartial(text(true));
      };
      rec.onerror = (e) => {
        const code = e && e.error || 'unknown';
        if (code === 'no-speech' || code === 'aborted') return; // a pause: onend restarts
        close(code);
      };
      rec.onend = () => {
        if (done) return;
        if (stopping) return close();
        const part = clean([join(live), interim].filter(Boolean).join(' ')); if (part) runs.push(part); live = []; interim = '';
        // A recogniser that keeps stopping at once is not going to work: give back what was heard.
        if (!got && ++quick > 40) return close();
        setTimer(() => { if (!done && !stopping) run(); else if (!done) close(); }, got ? 0 : 150);
      };
      try { rec.start(); } catch (e) { close(e && e.message || 'start_failed'); }
    }
    run();
    if (o.maxMs) limit = setTimer(finish, o.maxMs);
    return { finish, cancel() { if (done) return; done = true; if (quiet) clearTimer(quiet); if (limit) clearTimer(limit); try { rec.abort(); } catch (_) {} }, get text() { return text(true); } };
  }
  return Object.freeze({ capture, join });
});
