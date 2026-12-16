// Migration 0028: personal API keys. The browser may read its own keys' labels, never a hash and never anyone else's; only the server
// (service role) creates or revokes them.
import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { createDb, asUser, as } from '../helpers/db.mjs';

const A = '11111111-0000-4000-8000-000000000000', B = '22222222-0000-4000-8000-000000000000';
const H = (c) => c.repeat(64);
let db;
before(async () => {
  db = await createDb();
  for (const u of [A, B]) await db.query('insert into auth.users (id) values ($1)', [u]);
  await as(db, 'service_role', null, async () => {
    await db.query(`insert into public.api_keys (user_id, name, prefix, key_hash, scope) values ($1, 'Claude', 'crk_abcdefgh', $2, 'read'), ($3, 'B key', 'crk_zzzzzzzz', $4, 'crawl')`, [A, H('a'), B, H('b')]);
  });
});

test('a person sees only their own keys, and only the label columns', async () => {
  await asUser(db, A, async () => {
    const rows = (await db.query('select id, name, prefix, scope, created_at, last_used_at, revoked_at from public.api_keys')).rows;
    assert.deepEqual(rows.map((r) => r.name), ['Claude']);
    await assert.rejects(db.query('select key_hash from public.api_keys'), /permission denied/);
    await assert.rejects(db.query('select * from public.api_keys'), /permission denied/);
  });
});
test('the browser cannot create, change, revoke or delete keys (the server does that)', async () => {
  await asUser(db, A, async () => {
    await assert.rejects(db.query(`insert into public.api_keys (user_id, name, prefix, key_hash) values ($1, 'x', 'crk_abcdefgh', $2)`, [A, H('c')]), /permission denied/);
    await assert.rejects(db.query(`update public.api_keys set scope = 'crawl'`), /permission denied/);
    await assert.rejects(db.query(`update public.api_keys set revoked_at = now()`), /permission denied/);
    await assert.rejects(db.query(`delete from public.api_keys`), /permission denied/);
  });
});
test('the shape of a key is enforced by the database', async () => {
  await as(db, 'service_role', null, async () => {
    await assert.rejects(db.query(`insert into public.api_keys (user_id, name, prefix, key_hash) values ($1, 'x', 'crk_abcdefgh', 'not-a-hash')`, [A]), /check|violates/);
    await assert.rejects(db.query(`insert into public.api_keys (user_id, name, prefix, key_hash, scope) values ($1, 'x', 'crk_abcdefgh', $2, 'admin')`, [A, H('d')]), /check|violates/);
    await assert.rejects(db.query(`insert into public.api_keys (user_id, name, prefix, key_hash) values ($1, 'dup', 'crk_abcdefgh', $2)`, [A, H('a')]), /unique|duplicate/);
  });
});
test('deleting the person deletes their keys', async () => {
  await db.query('delete from auth.users where id = $1', [B]);
  assert.equal((await db.query('select count(*)::int as n from public.api_keys where user_id = $1', [B])).rows[0].n, 0);
});
