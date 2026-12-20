/* Voice engine: AI proposals. Gemini (or any model) may only PROPOSE a result for a hole the app
 * already chose. It never names the hole, never writes, and never reports success. Every proposed value
 * must come with the exact words it was based on; the app finds those words in the transcript itself.
 * A decoded proposal always becomes a spoken confirmation, never a direct save. */
(function (root, factory) {
  const A = typeof module === 'object' && module.exports ? require('./analyze.js') : root.ScratchVoice.analyze;
  const api = factory(A);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else { root.ScratchVoice = root.ScratchVoice || {}; root.ScratchVoice.proposal = api; }
})(typeof globalThis !== 'undefined' ? globalThis : this, function (A) {
  'use strict';

  const ALLOWED = new Set(['kind', 'speaker', 'result', 'putts', 'chips', 'penalties']);
  const VALUE_KEYS = new Set(['value', 'quote']);
  const RESULT_KEYS = new Set(['strokes', 'relative', 'quote']);

  /** Text for the model. The hole is given as context only; the reply schema has no hole field. */
  function buildPrompt({ transcript, par }) {
    return [
      'You read one thing a golfer said about the hole they are playing and extract what they reported.',
      `Par for this hole: ${par == null ? 'unknown' : par}.`,
      'Reply with JSON only, exactly this shape, no other keys:',
      '{"kind":"report|question|other","speaker":"self|other|unclear",',
      ' "result":{"strokes":int|null,"relative":int|null,"quote":"exact words"}|null,',
      ' "putts":{"value":int,"quote":"exact words"}|null, "chips":{...}|null, "penalties":{...}|null}',
      'Rules: quote must be copied word for word from the transcript. Use relative (bogey=1, par=0, birdie=-1) when',
      'they named a result word, strokes when they named a total. Use null when not stated. Never guess a hole.',
      `Transcript: ${JSON.stringify(transcript)}`
    ].join('\n');
  }

  /**
   * Strictly decode a model reply. Returns {ok:true, change, evidence} or {ok:false, reason}.
   * @param {unknown} raw string or object from the model
   * @param {string} transcript the exact captured text
   * @param {{par:number|null}} ctx
   */
  function decodeProposal(raw, transcript, ctx = { par: null }) {
    let p = raw;
    if (typeof p === 'string') { try { p = JSON.parse(p.trim().replace(/^```(?:json)?\s*|\s*```$/g, '')); } catch { return no('not_json'); } }
    if (!p || typeof p !== 'object' || Array.isArray(p)) return no('not_object');
    for (const k of Object.keys(p)) if (!ALLOWED.has(k)) return no('extra_key:' + k);
    if (p.kind !== 'report') return no('not_report');
    if (p.speaker !== 'self') return no('speaker');
    const change = {}, evidence = [], claims = [];
    const place = (quote) => {
      const at = A.locateQuote(transcript, quote);
      if (!at || at.ambiguous) return null;
      evidence.push(at); return at;
    };
    if (p.result != null) {
      if (typeof p.result !== 'object') return no('result_shape');
      for (const k of Object.keys(p.result)) if (!RESULT_KEYS.has(k)) return no('extra_key:result.' + k);
      const { strokes, relative, quote } = p.result;
      if ((strokes == null) === (relative == null)) return no('result_one_of');
      const at = place(quote);
      if (!at) return no('quote_not_found');
      // A number in the quote must be the number proposed.
      const nums = A.analyze(at.text).tokens.filter(t => t.num != null).map(t => t.num);
      if (strokes != null) {
        if (!Number.isInteger(strokes) || strokes < 1 || strokes > 30) return no('strokes_range');
        if (nums.length && !nums.includes(strokes)) return no('quote_number_mismatch');
        claims.push([at, 'strokes', strokes]);
        change.strokes = strokes;
      } else {
        if (!Number.isInteger(relative) || relative < -3 || relative > 5) return no('relative_range');
        if (nums.length) return no('quote_has_number');
        if (ctx.par != null) change.strokes = ctx.par + relative; else { change.relative = relative; change.pendingPar = true; }
      }
    }
    for (const k of ['putts', 'chips', 'penalties']) {
      if (p[k] == null) continue;
      if (typeof p[k] !== 'object') return no(k + '_shape');
      for (const kk of Object.keys(p[k])) if (!VALUE_KEYS.has(kk)) return no('extra_key:' + k + '.' + kk);
      if (!Number.isInteger(p[k].value) || p[k].value < 0 || p[k].value > 10) return no(k + '_range');
      const span = place(p[k].quote);
      if (!span) return no('quote_not_found');
      claims.push([span, k, p[k].value]);
      change[k] = p[k].value;
    }
    if (!Object.keys(change).length) return no('empty');
    if (change.strokes != null && (change.putts ?? 0) + (change.chips ?? 0) + (change.penalties ?? 0) > change.strokes) return no('stats_exceed_total');
    for (const [span, field, value] of claims) {
      if (!A.supportsValue(transcript, span, field, value)) return no('quote_role_mismatch');
    }
    return { ok: true, change, evidence };
  }
  const no = reason => ({ ok: false, reason });

  return Object.freeze({ buildPrompt, decodeProposal });
});
