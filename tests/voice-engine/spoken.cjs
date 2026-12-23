// Ben's rule (2026-12-23, web/engine/account.js): a memo with words that are not golf or grammar waits for "save it".
// Tests that check how a chatty memo is READ give that go-ahead here, the way a golfer would. Tests of what may be
// written without it must not use this.
const AC = require('../../web/engine/account.js');
const goAhead = (text) => typeof text === 'string' && AC.read(text).length && !AC.command(text).save ? `${text.replace(/[\s.!]+$/, '')} save it` : text;
module.exports = { goAhead };
