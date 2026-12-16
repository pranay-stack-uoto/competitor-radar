import { NextResponse } from 'next/server';
import { admin } from '@/lib/db';
import { route, requireUser, limit } from '@/lib/http';
import { HttpError, readJsonBody, needString, needUuid } from '@/lib/security/validate';
import { newKey, MAX_ACTIVE } from '@/lib/apikeys';
import { recordAudit } from '@/lib/auditTrail';

export const maxDuration = 15;

// Make or revoke one of your own API keys (migration 0028). Keys are not tied to a project: a key sees what its owner sees, and every
// connector request re-checks the owner's role on the project it asks about. The new key is returned once and never stored in clear.
export const POST = route(async (req) => {
  const auth = await requireUser(req);
  const body = await readJsonBody(req);
  await limit(auth, 'apiKeys');
  const db = admin();
  if (body.action === 'create') {
    const name = needString(body.name, { max: 60, what: 'name' });
    const scope = body.scope === 'crawl' ? 'crawl' : 'read';
    const { count } = await db.from('api_keys').select('id', { count: 'exact', head: true }).eq('user_id', auth.user.id).is('revoked_at', null);
    if ((count || 0) >= MAX_ACTIVE) throw new HttpError(400, `You already have ${MAX_ACTIVE} active keys. Revoke one first.`);
    const k = newKey();
    const { data, error } = await db.from('api_keys').insert({ user_id: auth.user.id, name, prefix: k.prefix, key_hash: k.hash, scope }).select('id,name,prefix,scope,created_at').single();
    if (error) throw new Error('key insert failed');
    await recordAudit(db, { actor: auth.user.id, action: 'api_key.created', targetType: 'api_key', targetId: data.id, detail: { scope } });
    return NextResponse.json({ key: k.key, ...data });
  }
  if (body.action === 'revoke') {
    const id = needUuid(body.id, 'key');
    const { data } = await db.from('api_keys').update({ revoked_at: new Date().toISOString() }).eq('id', id).eq('user_id', auth.user.id).is('revoked_at', null).select('id');
    if (!data?.length) throw new HttpError(404, 'Not found');
    await recordAudit(db, { actor: auth.user.id, action: 'api_key.revoked', targetType: 'api_key', targetId: id });
    return NextResponse.json({ revoked: true });
  }
  throw new HttpError(400, 'Unknown action');
});
