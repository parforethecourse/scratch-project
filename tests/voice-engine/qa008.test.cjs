// QA-008 (Codex, c2ee314): all 183 sequences. codex-ledger.json holds what the report saw on the engine it reviewed;
// reviewed.json holds the card after every turn on the one-history engine, read through case by case on 2026-12-22.
const test = require('node:test'), assert = require('node:assert/strict');
const { runRow } = require('./qa008/ledger.cjs'), rows = require('./qa008/codex-ledger.json'), want = require('./qa008/reviewed.json');
for (const r of rows) test(`${r.id}: ${r.turns.map(t => t.text || t.channel || t).join(' → ').slice(0, 110)}`, async () => assert.deepEqual((await runRow(r, want[r.id])).states, want[r.id]));
