// Whole conversations replayed through the engine, the way the sandbox runs them on a phone: every spoken
// reply is "played" (armPrompt) before the next turn. Acceptance (Ben's phone test, 2026-12-20): the question
// rate on turns that were not answers stays under 10%, scores and clubs land on the right holes, and nothing
// else is written. Add each tester log here as a new file in conversations/.
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path');
const { replay } = require('./replay.cjs');
const { holeTotals } = require('../../web/engine/reducer.js');

const dir = path.join(__dirname, 'conversations');
for (const file of fs.readdirSync(dir).filter(f => f.endsWith('.json'))) {
  test(`conversation ${file}: question rate under 10%, right holes, nothing else written`, async () => {
    const conv = JSON.parse(fs.readFileSync(path.join(dir, file), 'utf8'));
    const { card, rate, questions, turns } = await replay(conv);
    const trace = turns.map(x => `${x.answering ? '  > ' : '    '}${x.text} => ${x.kind}/${x.reason} ${x.say ? JSON.stringify(x.say) : ''}`).join('\n');
    test.diagnostic?.(`${file}: question rate ${(100 * rate).toFixed(0)}% (${questions.length} of ${turns.filter(x => !x.answering).length})`);
    // A conversation built to trigger planned questions states how many; any other conversation stays under 10%.
    if (conv.questions != null) assert.equal(questions.length, conv.questions, trace);
    else assert.ok(rate < 0.10, `question rate ${(100 * rate).toFixed(0)}%\n${trace}`);
    const scores = Object.fromEntries(Object.entries(card.holeData).filter(([, h]) => h.score != null).map(([h, d]) => [h, d.score]));
    assert.deepEqual(scores, conv.expect.scores, trace);
    assert.equal(card.cursor, conv.expect.cursor, trace);
    for (const [h, flags] of Object.entries(conv.expect.mulligans || {})) assert.deepEqual(card.holeData[h].shots.map(s => !!s.mulligan), flags, `mulligans on ${h}\n${trace}`);
    for (const [h, list] of Object.entries(conv.expect.totals || {})) assert.deepEqual(card.holeData[h].shots.map(x => x.total ?? null), list, `distances on ${h}\n${trace}`);
    for (const k of ['putts', 'chips']) for (const [h, n] of Object.entries(conv.expect[k] || {})) assert.equal(card.holeData[h][k], n, `${k} on ${h}\n${trace}`);
    for (const k of ['gross', 'net']) for (const [h, n] of Object.entries(conv.expect[k] || {})) assert.equal(holeTotals(card.holeData[h])[k], n, `${k} on ${h}\n${trace}`);
    for (const [h, clubs] of Object.entries(conv.expect.clubs || {})) assert.deepEqual(card.holeData[h].shots.map(s => s.club), clubs, `hole ${h}\n${trace}`);
  });
}
