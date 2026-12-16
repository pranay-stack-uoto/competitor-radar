// Personal API keys (migration 0028): made here, stored only as a hash, checked on every connector request.
// Kept free of Next.js imports so it can be unit tested.
const crypto = require('node:crypto');
const { HttpError, isUuid } = require('./security/validate');
const { atLeast } = require('./security/roles');

const MAX_ACTIVE = 10; // per person: enough for a few tools, small enough that a leaked session cannot mint hundreds

// 32 random bytes: too long to guess, so a plain SHA-256 (no salt) is the right way to store it.
function newKey() {
  const key = 'crk_' + crypto.randomBytes(32).toString('base64url');
  return { key, prefix: key.slice(0, 12), hash: hashKey(key) };
}
const hashKey = (key) => crypto.createHash('sha256').update(String(key)).digest('hex');

// "Bearer crk_..." -> the key, or null. Anything else (a Supabase session token, junk) is not a key.
function keyFromHeader(header) {
  const m = /^Bearer\s+(crk_[A-Za-z0-9_-]{43})\s*$/.exec(String(header || ''));
  return m ? m[1] : null;
}

// The person behind a key, or a 401. A revoked or unknown key looks the same as a wrong one.
async function userForKey(db, key) {
  if (!key) throw new HttpError(401, 'Missing or invalid API key');
  const { data } = await db.from('api_keys').select('id,user_id,scope,revoked_at,last_used_at').eq('key_hash', hashKey(key)).maybeSingle();
  if (!data || data.revoked_at) throw new HttpError(401, 'Missing or invalid API key');
  // At most one write a minute per key, so a busy connector does not turn every call into an update.
  if (!data.last_used_at || Date.now() - Date.parse(data.last_used_at) > 60 * 1000) await db.from('api_keys').update({ last_used_at: new Date().toISOString() }).eq('id', data.id);
  return { keyId: data.id, userId: data.user_id, scope: data.scope };
}

// The key's owner must still have at least `need` on the project. Asked fresh every time, so removing someone from an
// organisation also cuts off their keys. Unknown and forbidden projects both look like 404, as for the browser.
async function keyProject(db, who, projectId, columns = 'id', need = 'viewer') {
  if (!isUuid(projectId)) throw new HttpError(400, 'project_id must be a project id from list_projects');
  projectId = projectId.toLowerCase();
  const { data: role, error } = await db.rpc('project_role_for', { pid: projectId, uid: who.userId });
  if (error) throw new Error('role lookup failed');
  if (!atLeast(role, 'viewer')) throw new HttpError(404, 'Not found');
  if (!atLeast(role, need)) throw new HttpError(403, 'You do not have permission to do that.');
  const { data } = await db.from('projects').select(columns).eq('id', projectId).maybeSingle();
  if (!data) throw new HttpError(404, 'Not found');
  return { ...data, role };
}

// Every project the key's owner can see: those in their organisations plus any older project they created before organisations existed.
async function keyProjects(db, who) {
  const { data: orgs } = await db.from('organisation_members').select('organisation_id').eq('user_id', who.userId);
  const ids = (orgs || []).map((o) => o.organisation_id);
  const cols = 'id,domain,name,verified,keywords,locations,created_at';
  const [{ data: inOrgs }, { data: own }] = await Promise.all([
    ids.length ? db.from('projects').select(cols).in('organisation_id', ids) : { data: [] },
    db.from('projects').select(cols).eq('user_id', who.userId).is('organisation_id', null),
  ]);
  const seen = new Map();
  for (const p of [...(inOrgs || []), ...(own || [])]) seen.set(p.id, p);
  return [...seen.values()].sort((a, b) => String(a.created_at).localeCompare(String(b.created_at)));
}

module.exports = { MAX_ACTIVE, newKey, hashKey, keyFromHeader, userForKey, keyProject, keyProjects };
