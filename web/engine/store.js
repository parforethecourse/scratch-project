/* Voice engine: on-device storage. One key per owner holds every voice-engine round, so a save is one
 * atomic setItem. In a browser, navigator.locks serialises tabs; a write that fails leaves the old copy.
 * This module is NOT wired into the app. It uses its own key prefix and never reads or writes app keys. */
(function (root, factory) {
  const R = typeof module === 'object' && module.exports ? require('./reducer.js') : root.ScratchVoice.reducer;
  const api = factory(R);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else { root.ScratchVoice = root.ScratchVoice || {}; root.ScratchVoice.store = api; }
})(typeof globalThis !== 'undefined' ? globalThis : this, function (R) {
  'use strict';
  const PREFIX = 'scratch.voice-engine.v1:';

  /**
   * Run fn(card) against the stored card and persist its result in one write.
   * fn returns {card?, ...result}. If card is returned and differs, it is written.
   * @typedef {{load(owner:string, roundId:string):Promise<any>, transact(owner:string, roundId:string, fn:(card:any)=>any):Promise<any>}} Store
   */

  /** In-memory store for tests. failNext(n) makes the next n writes throw like a full disk. */
  function memoryStore(initial = {}) {
    const data = JSON.parse(JSON.stringify(initial));
    let fail = 0, chain = Promise.resolve();
    const api = {
      writes: 0,
      failNext(n = 1) { fail = n; },
      async load(owner, roundId) { return JSON.parse(JSON.stringify(data[owner]?.[roundId] ?? null)); },
      put(card) { (data[card.owner] ??= {})[card.roundId] = JSON.parse(JSON.stringify(card)); },
      transact(owner, roundId, fn) {
        const run = chain.then(async () => {
          const current = JSON.parse(JSON.stringify(data[owner]?.[roundId] ?? null));
          const out = await fn(current);
          if (out && out.card && out.card !== current && R.stable(out.card) !== R.stable(current)) {
            if (fail > 0) { fail--; const e = new Error('QuotaExceededError'); e.name = 'QuotaExceededError'; throw e; }
            (data[owner] ??= {})[roundId] = JSON.parse(JSON.stringify(out.card));
            api.writes++;
          }
          return out;
        });
        chain = run.catch(() => {});
        return run;
      }
    };
    return api;
  }

  /** localStorage store with a cross-tab lock. */
  function browserStore(storage = globalThis.localStorage, locks = globalThis.navigator && globalThis.navigator.locks) {
    const key = owner => PREFIX + owner;
    const read = owner => { try { return JSON.parse(storage.getItem(key(owner)) || '{}'); } catch { return null; } };
    return {
      async load(owner, roundId) { const all = read(owner); return all ? all[roundId] ?? null : null; },
      async transact(owner, roundId, fn) {
        const body = async () => {
          const all = read(owner);
          if (all == null) throw new Error('Stored voice-engine data is unreadable; refusing to overwrite it.');
          const current = all[roundId] ?? null;
          const out = await fn(current);
          if (out && out.card && R.stable(out.card) !== R.stable(current)) {
            all[out.card.roundId] = out.card;
            storage.setItem(key(owner), JSON.stringify(all)); // throws on quota: nothing was written
            const check = read(owner);
            if (!check || R.stable(check[out.card.roundId]) !== R.stable(out.card)) throw new Error('Write did not persist.');
          }
          return out;
        };
        if (locks && typeof locks.request === 'function') return locks.request(PREFIX + 'lock:' + owner, { mode: 'exclusive' }, body);
        return body();
      }
    };
  }

  return Object.freeze({ memoryStore, browserStore, PREFIX });
});
