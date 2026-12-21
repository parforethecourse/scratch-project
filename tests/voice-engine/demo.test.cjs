// The sandbox page loads the engine with plain <script> tags (no build). Every module an engine file requires
// must be loaded by demo.html before the file that needs it, or the page breaks on the phone.
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path');
const dir = path.join(__dirname, '../../web/engine');
const html = fs.readFileSync(path.join(dir, 'demo.html'), 'utf8');
const order = [...html.matchAll(/<script src="([^"]+)"><\/script>/g)].map(m => m[1]);

test('demo.html loads every engine dependency before its users', () => {
  for (const f of order.filter(f => f.endsWith('.js'))) {
    const src = fs.readFileSync(path.join(dir, f), 'utf8');
    for (const [, dep] of src.matchAll(/require\('\.\/([^']+)'\)/g)) {
      assert.ok(order.includes(dep), `${f} needs ${dep}, which demo.html never loads`);
      assert.ok(order.indexOf(dep) < order.indexOf(f), `${dep} must load before ${f}`);
    }
  }
});
