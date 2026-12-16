import { NextResponse } from 'next/server';
import { admin } from '@/lib/db';
import { route } from '@/lib/http';
import { readJsonBody } from '@/lib/security/validate';
import { LIMITS, IP_LIMIT, ipKey, checkLimit } from '@/lib/security/ratelimit';
import { keyFromHeader, userForKey } from '@/lib/apikeys';
import { handleMessage } from '@/lib/mcp/protocol';
import { makeCaller } from '@/lib/mcp/tools';

export const maxDuration = 60;

// The Claude connector (MCP over streamable HTTP, stateless). Authenticated by a personal API key (migration 0028), NOT a browser session:
// the key's owner is re-checked against each project on every call (lib/apikeys.js). One JSON-RPC message per POST, JSON reply.
export const POST = route(async (req) => {
  const db = admin();
  const rpc = (args) => db.rpc('rate_limit_hit', args);
  const ip = ipKey(req.headers); // floods and key guessing are limited before the key is even looked up
  if (ip) await checkLimit({ rpc, key: ip, windowSec: IP_LIMIT.windowSec, max: IP_LIMIT.max });
  const who = await userForKey(db, keyFromHeader(req.headers.get('authorization')));
  await checkLimit({ rpc, key: `mcp:${who.keyId}`, ...LIMITS.mcp });
  const msg = await readJsonBody(req, { maxBytes: 32 * 1024 });
  const rateCrawl = () => checkLimit({ rpc, key: `mcpCrawl:${who.keyId}`, ...LIMITS.mcpCrawl });
  const reply = await handleMessage(msg, { call: makeCaller({ db, who, rateCrawl }) });
  if (!reply) return new NextResponse(null, { status: 202 }); // a notification: accepted, nothing to say
  return NextResponse.json(reply);
});

// No server-to-client stream and no sessions in this server: the spec's answer for both is 405.
export const GET = () => new NextResponse(null, { status: 405, headers: { allow: 'POST' } });
export const DELETE = GET;
