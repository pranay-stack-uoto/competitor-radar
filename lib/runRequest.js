import { today, kickWorker } from './db';
import { enqueue } from './queue';
import { retireStaleJobs } from './pipeline';
import { requireRun } from './entitlements';

// Asks for a refresh of one project now: the "Crawl now" button and the Claude connector both come here, so the same once-per-30-minutes
// rule and the same trial/plan check apply to both. `p` needs id and organisation_id and must already be verified and access-checked.
// mode: 'full' = search Google again now; 'recrawl' = read every site again (Crawl now); null = only sites without a score today.
export async function requestRun(db, p, mode = null) {
  await retireStaleJobs(db, today(), p.id);
  // Each discovery run costs search credits, so a manual refresh is limited to once every 30 minutes.
  const { data: recent } = await db.from('jobs').select('updated_at,status').eq('project_id', p.id).eq('kind', 'discover').order('id', { ascending: false }).limit(1);
  const last = recent?.[0];
  if (last && ['queued', 'running'].includes(last.status)) return { queued: false, busy: true, message: 'A search is already running. Results will appear in a few minutes.' };
  if (last && Date.now() - new Date(last.updated_at).getTime() < 30 * 60 * 1000) {
    const mins = Math.ceil((30 * 60 * 1000 - (Date.now() - new Date(last.updated_at).getTime())) / 60000);
    return { queued: false, tooSoon: true, message: `You searched recently. You can search again in ${mins} minute${mins === 1 ? '' : 's'}.` };
  }
  const { data: running } = await db.from('jobs').select('id').eq('project_id', p.id).eq('day', today()).in('status', ['queued', 'running']).limit(1);
  if (!running?.length) {
    await requireRun(db, p.organisation_id); // spends one run of the free trial (402 when it is used up)
    await enqueue(db, { projectId: p.id, day: today(), kind: 'discover', domain: mode === 'full' || mode === 'recrawl' ? mode : null });
  }
  await kickWorker().done;
  return { queued: true };
}
