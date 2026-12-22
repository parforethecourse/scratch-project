#!/usr/bin/env node
// Refreshes EVERYDAY_SOUNDS in web/engine/lexicon.js: every common English word that the sound match would turn into a
// golf word. The word list is not a dependency of the app or of the tests; point this at an unpacked copy:
//   npm i --prefix /tmp/words wordlist-english && node tests/voice-engine/everyday-sounds.cjs /tmp/words/node_modules/wordlist-english
const fs = require('node:fs'), path = require('node:path');
const A = require('../../web/engine/analyze.js'), file = path.join(__dirname, '../../web/engine/lexicon.js');
const dir = process.argv[2]; if (!dir) { console.error('Usage: everyday-sounds.cjs <wordlist-english folder>'); process.exit(1); }
const common = new Set();
for (const size of [10, 20]) for (const kind of ['english', 'american']) for (const w of JSON.parse(fs.readFileSync(path.join(dir, `${kind}-words-${size}.json`), 'utf8'))) common.add(w.toLowerCase());
// Everyday words outside the most common list that were found to be misread in review.
const found = new Set(['pears', 'pore', 'bert', 'buggies', 'baggy', 'boggy', 'boogie', 'bogus', 'beagle', 'iran', 'aaron', 'drover', 'potters', 'wedgie', 'wedgies', 'pit', 'buttered', 'pouch', 'bird', 'birds', 'buggy', 'potter', 'pear', 'diver']);
for (const w of common) {
  if (!/^[a-z]{3,}$/.test(w)) continue;
  for (const s of [w, `I made ${w}`, `I hit ${w}`, `I just ${w} it`, `I hit my ${w}`]) if (A.analyze(s).soundAlike.some(x => x.heard.toLowerCase() === w)) found.add(w);
}
const lines = ['']; for (const w of [...found].sort()) { if ((lines.at(-1) + ' ' + w).length > 140) lines.push(''); lines[lines.length - 1] += (lines.at(-1) ? ' ' : '') + w; }
const src = fs.readFileSync(file, 'utf8'), block = /const EVERYDAY_SOUNDS = \([\s\S]*?\)\.split\(' '\);/;
if (!block.test(src)) throw new Error('EVERYDAY_SOUNDS not found');
fs.writeFileSync(file, src.replace(block, `const EVERYDAY_SOUNDS = (${lines.map((l, i) => `'${l}${i < lines.length - 1 ? ' ' : ''}'`).join(' +\n    ')}).split(' ');`));
console.log(`${found.size} words`);
