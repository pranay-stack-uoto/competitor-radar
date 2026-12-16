import { NextResponse } from 'next/server';
import { admin } from '@/lib/db';
import { requestRun } from '@/lib/runRequest';
import { route, requireUser, requireProject, limit, audit } from '@/lib/http';
import { HttpError, readJsonBody } from '@/lib/security/validate';

export const maxDuration = 60;

// A new project should not wait until tomorrow 09:00: queue its first discovery now. Also behind "Crawl now" and "Find new competitors".
export const POST = route(async (req) => {
  const auth = await requireUser(req);
  const body = await readJsonBody(req);
  const p = await requireProject(auth, body.projectId, 'id,verified,organisation_id');
  if (!p.verified) throw new HttpError(403, 'Verify ownership first');
  await limit(auth, 'projectStart');
  const r = await requestRun(admin(), p, body.full === true ? 'full' : body.recrawl === true ? 'recrawl' : null);
  if (r.queued) await audit(auth, p, 'project.run_requested');
  return NextResponse.json(r);
});
