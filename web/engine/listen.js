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

  const words = (s) => clean(s).toLowerCase();
  /** Does b say everything a said, from its first word, and then more? */
  const extendsIt = (a, b) => !!a && words(b).startsWith(words(a) + ' ');

  /**
   * Join the final pieces of one recogniser run. Some phones repeat the phrase so far in each new piece ("driver",
   * "driver 240"): a piece that extends the one before it replaces it. The same words again are a second stroke
   * ("I chipped", "I chipped"), unless this run has already shown that it repeats itself.
   */
  function join(pieces) {
    const list = pieces.map(clean).filter(Boolean), repeats = list.some((p, i) => i > 0 && extendsIt(list[i - 1], p)), out = [];
    for (const p of list) {
      const last = out[out.length - 1];
      if (last && (extendsIt(last, p) || repeats && words(last) === words(p))) out[out.length - 1] = p;
      else out.push(p);
    }
    return out.join(' ');
  }
  /** Add a finished run. A phone that restarts and hands back the whole memo so far has revised it, not repeated it. */
  function addRun(runs, part) {
    const p = clean(part); if (!p) return runs;
    return extendsIt(runs.join(' '), p) ? [p] : [...runs, p];
  }

  /**
   * @param {{create:()=>any, onText:(text:string, alternatives:string[])=>void, onPartial?:(text:string)=>void, onError?:(code:string)=>void,
   *   onEnd?:()=>void, onLate?:(text:string)=>void, silenceMs?:number|null, maxMs?:number, setTimer?:(f:()=>void,ms:number)=>any, clearTimer?:(t:any)=>void}} o
   */
  function capture(o) {
    const setTimer = o.setTimer || ((f, ms) => setTimeout(f, ms)), clearTimer = o.clearTimer || ((t) => clearTimeout(t));
    let runs = []; // finals of each finished recogniser run
    let live = [], interim = '', rec = null, stopping = false, done = false, quiet = null, limit = null, quick = 0;
    const current = (withInterim) => join(withInterim && interim ? [...live, interim] : live);
    const text = (withInterim) => clean(addRun(runs, current(withInterim)).join(' '));
    let others = []; // the phone's second choices for what is in text(), best first
    let given = null; // what was handed over

    function close(error) {
      if (done) return; done = true;
      if (quiet) clearTimer(quiet); if (limit) clearTimer(limit);
      // Words still marked interim when the golfer taps are words they said: keep them.
      const heard = text(true);
      if (error) { if (o.onError) o.onError(error); }
      given = heard; if (heard) o.onText(heard, others.filter(t => words(t) !== words(heard))); else if (o.onEnd) o.onEnd();
    }
    function finish() { if (done || stopping) return; stopping = true; try { rec.stop(); } catch (_) { close(); return; } setTimer(() => { if (interim) setTimer(() => close(), 4500); else close(); }, 1500); }
    function bump() { if (o.silenceMs == null) return; if (quiet) clearTimer(quiet); quiet = setTimer(finish, o.silenceMs); }

    function run() {
      rec = o.create(); rec.continuous = true; rec.interimResults = true; rec.maxAlternatives = 5;
      let got = false;
      const mine = rec;
      rec.onresult = (e) => {
        if (done && (given == null || mine !== rec)) return; // cancelled, or an older run
        got = true; quick = 0; live = []; interim = '';
        for (let i = 0; i < e.results.length; i++) { const t = e.results[i][0].transcript; if (e.results[i].isFinal) live.push(t); else interim += ' ' + t; }
        interim = clean(interim);
        const finals = Array.from(e.results).filter(r => r.isFinal); others = [];
        for (let k = 1; k < 5; k++) if (finals.some(r => r[k])) others.push(clean(addRun(runs, join(finals.map(r => (r[k] || r[0]).transcript))).join(' ')));
        others = [...new Set(others)];
        if (done) { const t = text(false); if (t && words(t) !== words(given)) { given = t; if (o.onLate) o.onLate(t); } return; } // the phone finished after we stopped waiting
        bump(); if (o.onPartial) o.onPartial(text(true));
      };
      rec.onerror = (e) => {
        const code = e && e.error || 'unknown';
        if (code === 'no-speech' || code === 'aborted') return; // a pause: onend restarts
        close(code);
      };
      rec.onend = () => {
        if (done) return;
        if (stopping) return close();
        runs = addRun(runs, current(true)); live = []; interim = '';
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
