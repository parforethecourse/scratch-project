// Runs the PROPOSED score-batch RPC (docs/voice-engine/score-batch-rpc.sql) in PGlite with stubbed auth.
// Uses the app's existing dev dependency @electric-sql/pglite (run `npm install` at the repo root first).
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path');
let PGlite;
try { ({ PGlite } = require('@electric-sql/pglite')); } catch { PGlite = null; }

const A = '00000000-0000-4000-8000-00000000000a', B = '00000000-0000-4000-8000-00000000000b';
const SQL = fs.readFileSync(path.join(__dirname, '../../docs/voice-engine/score-batch-rpc.sql'), 'utf8');

test('proposed score-batch RPC enforces owner, unique IDs, versions and closed rounds', { skip: !PGlite && 'run npm install at the repo root for PGlite' }, async () => {
  const db = new PGlite();
  await db.exec(`
    create role anon; create role authenticated; create role service_role;
    create schema auth; create table auth.users(id uuid primary key);
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
    insert into auth.users values ('${A}'), ('${B}');
    create table public.scratch_round_sessions(user_id uuid, round_id text, closed_at timestamptz, primary key(user_id, round_id));`);
  await db.exec(SQL);
  const as = async (uid, args) => {
    await db.exec(`select set_config('test.uid', '${uid}', false)`);
    const r = await db.query('select public.scratch_apply_score_batch($1,$2,$3,$4,$5::jsonb) as r', args);
    return r.rows[0].r;
  };
  const ev = JSON.stringify([{ type: 'RecordResult', hole: 5, strokes: 5 }, { type: 'WriteActs', hole: 5, acts: [{ id: 'c1.1', type: 'swing', status: 'counted', club: 'Driver' }] }]);
  assert.deepEqual(await as(A, ['R', 'b:1', 'aaaaaaaa', 0, ev]), { status: 'applied', version: 1 });
  assert.deepEqual(await as(A, ['R', 'b:1', 'aaaaaaaa', 0, ev]), { status: 'replay', version: 1 });
  assert.deepEqual(await as(A, ['R', 'b:1', 'bbbbbbbb', 1, ev]), { status: 'rejected', reason: 'id_reuse' });
  assert.deepEqual(await as(A, ['R', 'b:2', 'cccccccc', 0, ev]), { status: 'conflict', version: 1 });
  // Another owner has their own log; A's rows are invisible to B's IDs.
  assert.deepEqual(await as(B, ['R', 'b:1', 'bbbbbbbb', 0, ev]), { status: 'applied', version: 1 });
  assert.deepEqual(await as(A, ['R', 'b:3', 'dddddddd', 1, JSON.stringify([{ type: 'RecordResult', hole: 19, strokes: 5 }])]), { status: 'rejected', reason: 'bad_events' });
  assert.deepEqual(await as(A, ['R', 'b:3', 'dddddddd', 1, JSON.stringify([{ type: 'Teleport', hole: 3 }])]), { status: 'rejected', reason: 'bad_events' });
  assert.deepEqual(await as(A, ['R', 'b:3', 'dddddddd', 1, JSON.stringify([{ type: 'WriteActs', hole: 5, acts: 3 }])]), { status: 'rejected', reason: 'bad_events' });
  await db.exec(`insert into public.scratch_round_sessions values ('${A}', 'R', now())`);
  assert.deepEqual(await as(A, ['R', 'b:4', 'eeeeeeee', 1, ev]), { status: 'rejected', reason: 'closed' });
  await assert.rejects(as('', ['R', 'b:5', 'ffffffff', 0, ev]), /not authenticated/);
  await db.close();
});
