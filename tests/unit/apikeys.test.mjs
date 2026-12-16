import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const { newKey, hashKey, keyFromHeader, userForKey, keyProject } = createRequire(import.meta.url)('../../lib/apikeys.js');

// A tiny stand-in for the Supabase client: records calls and answers from a table of rows.
function fakeDb({ keys = [], role = null, project = null, roleError = null } = {}) {
  const calls = [];
  const q = (table) => {
    const f = { op: 'select', eq: {} };
    const api = {
      select() { return api; }, update(v) { f.op = 'update'; f.v = v; return api; },
      eq(k, v) { f.eq[k] = v; return api; },
      async maybeSingle() { calls.push({ table, ...f }); if (table === 'api_keys') return { data: keys.find((k) => k.key_hash === f.eq.key_hash) || null }; return { data: project }; },
      then(res) { calls.push({ table, ...f }); return Promise.resolve({ data: null }).then(res); },
    };
    return api;
  };
  return { calls, from: q, rpc: async (name, args) => { calls.push({ rpc: name, args }); return { data: role, error: roleError }; } };
}

test('keys are long, random, prefixed, and only their hash is kept', () => {
  const a = newKey(), b = newKey();
  assert.match(a.key, /^crk_[A-Za-z0-9_-]{43}$/);
  assert.notEqual(a.key, b.key);
  assert.equal(a.hash, hashKey(a.key)); assert.match(a.hash, /^[0-9a-f]{64}$/);
  assert.equal(a.prefix, a.key.slice(0, 12)); assert.ok(!a.prefix.includes(a.key.slice(12)));
});
test('only a well-formed Bearer key is read from the header; session tokens and junk are not keys', () => {
  const { key } = newKey();
  assert.equal(keyFromHeader(`Bearer ${key}`), key);
  assert.equal(keyFromHeader(`bearer ${key}`), null);
  assert.equal(keyFromHeader('Bearer eyJhbGciOiJIUzI1NiJ9.x.y'), null);
  assert.equal(keyFromHeader(`Bearer ${key}x`), null);
  assert.equal(keyFromHeader(undefined), null);
});
test('unknown, revoked and missing keys are all the same 401', async () => {
  const { key, hash } = newKey();
  for (const db of [fakeDb(), fakeDb({ keys: [{ id: 'k', user_id: 'u', scope: 'read', key_hash: hash, revoked_at: '2026-01-01' }] })]) {
    await assert.rejects(userForKey(db, key), (e) => e.status === 401);
  }
  await assert.rejects(userForKey(fakeDb(), null), (e) => e.status === 401);
});
test('a live key gives its owner and scope, and records use at most once a minute', async () => {
  const { key, hash } = newKey();
  const db = fakeDb({ keys: [{ id: 'k', user_id: 'u', scope: 'crawl', key_hash: hash, revoked_at: null, last_used_at: null }] });
  assert.deepEqual(await userForKey(db, key), { keyId: 'k', userId: 'u', scope: 'crawl' });
  assert.ok(db.calls.some((c) => c.op === 'update' && c.v.last_used_at));
  const recent = fakeDb({ keys: [{ id: 'k', user_id: 'u', scope: 'read', key_hash: hash, revoked_at: null, last_used_at: new Date().toISOString() }] });
  await userForKey(recent, key);
  assert.ok(!recent.calls.some((c) => c.op === 'update'));
});
test('project access is re-checked against the key owner\'s current role every time', async () => {
  const who = { userId: '33333333-0000-4000-8000-000000000000' }, pid = 'AAAAAAAA-0000-4000-8000-000000000000';
  await assert.rejects(keyProject(fakeDb(), who, 'not-an-id'), (e) => e.status === 400);
  await assert.rejects(keyProject(fakeDb({ role: null, project: { id: pid } }), who, pid), (e) => e.status === 404, 'no role looks like no project');
  await assert.rejects(keyProject(fakeDb({ role: 'viewer', project: { id: pid } }), who, pid, 'id', 'member'), (e) => e.status === 403);
  await assert.rejects(keyProject(fakeDb({ roleError: { code: 'XX' } }), who, pid), /role lookup failed/);
  const db = fakeDb({ role: 'member', project: { id: pid.toLowerCase(), domain: 'x.com' } });
  assert.deepEqual(await keyProject(db, who, pid, 'id,domain', 'member'), { id: pid.toLowerCase(), domain: 'x.com', role: 'member' });
  assert.deepEqual(db.calls[0], { rpc: 'project_role_for', args: { pid: pid.toLowerCase(), uid: who.userId } });
});
