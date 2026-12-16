// Runs the connector's tools for the person behind an API key. Server-only. Every project tool re-checks that person's role on the project
// (lib/apikeys.js keyProject), then reads with the server client; nothing here trusts the project id beyond that check.
import { keyProject, keyProjects } from '../apikeys';
import { loadProjectBundle } from '../projectData';
import { techAudit } from '../report';
import { siteRecord, buildFindings } from '../industry';
import { requestRun } from '../runRequest';
import { progressOf, etaText } from '../progress';
import { HttpError } from '../security/validate';
import { recordAudit } from '../auditTrail';
import { clean, UNTRUSTED_NOTE, projectsView, scorecardView, issuesView, explainView, competitorsView, keywordsView, robotsView, contactsView } from './views';

const PROJECT_COLS = 'id,domain,name,verified,keywords,locations,organisation_id';

// The analyses the report page computes in the browser, computed the same way here so both show the same issues.
function analyses(b) {
  if (!b.me) return {};
  let findings = [];
  try {
    const mine = siteRecord(b.project.domain, b.me.overall, b.me.details?.profile);
    const rest = b.others.map((o) => siteRecord(o.domain, o.overall, o.details?.profile)).filter(Boolean);
    findings = buildFindings(mine, rest, (b.industry || []).filter((h) => h.day < b.report.day)).findings;
  } catch { /* the same as the page: market gaps are simply left out */ }
  return { pageAudit: techAudit(b.me.details?.profile), findings };
}

// `rateCrawl()` throws when this key has started too many refreshes today (lib/http-style limit, supplied by the route).
export function makeCaller({ db, who, rateCrawl }) {
  return async (name, args) => {
    if (name === 'list_projects') return clean({ ...projectsView(await keyProjects(db, who)), note: UNTRUSTED_NOTE });
    const p = await keyProject(db, who, args.project_id, PROJECT_COLS, name === 'start_crawl' ? 'member' : 'viewer');

    if (name === 'start_crawl') {
      if (who.scope !== 'crawl') throw new HttpError(403, 'This API key is read-only. Make a key with "can start crawls" ticked on the Connect to Claude page.');
      if (!p.verified) throw new HttpError(403, 'Verify ownership of this website first.');
      await rateCrawl();
      const mode = args.mode === 'full' ? 'full' : 'recrawl';
      const r = await requestRun(db, p, mode);
      if (r.queued) await recordAudit(db, { org: p.organisation_id, actor: who.userId, action: 'project.run_requested', targetType: 'project', targetId: p.id, detail: { via: 'api_key', key: who.keyId, mode } });
      return clean({ project: p.domain, ...r, ...(r.queued ? { message: 'Refresh started. It usually takes 3 to 10 minutes; call crawl_progress to follow it.' } : {}) });
    }
    if (name === 'crawl_progress') {
      const { data: last } = await db.from('jobs').select('created_at').eq('project_id', p.id).eq('kind', 'discover').order('id', { ascending: false }).limit(1);
      const since = last?.[0]?.created_at;
      if (!since || Date.now() - Date.parse(since) > 6 * 3600 * 1000) return { project: p.domain, phase: 'idle', message: 'No refresh in the last 6 hours.' };
      const { data: jobs } = await db.from('jobs').select('kind,status,started_at,finished_at').eq('project_id', p.id).in('kind', ['discover', 'crawl']).gte('created_at', since).limit(500);
      const g = progressOf(jobs || [], Date.now());
      return { project: p.domain, started_at: since, ...g, time_left: etaText(g.etaSeconds) || null };
    }

    const b = await loadProjectBundle(db, p);
    if (name === 'get_scorecard') return clean(scorecardView(b));
    if (name === 'get_competitors') return clean({ ...competitorsView(b), note: UNTRUSTED_NOTE });
    if (name === 'get_keywords') return clean({ ...keywordsView(b), note: UNTRUSTED_NOTE });
    if (name === 'get_robots') return clean({ ...robotsView(b), note: UNTRUSTED_NOTE });
    if (name === 'get_contacts') return clean({ ...contactsView(b), note: UNTRUSTED_NOTE });
    const extra = analyses(b);
    if (name === 'list_issues') return clean(issuesView(b, extra, { area: args.area, kind: args.kind }));
    if (name === 'explain_issue') {
      if (typeof args.issue_id !== 'string' || args.issue_id.length > 80) throw new HttpError(400, 'issue_id must be an id from list_issues');
      const out = b.me ? explainView(b, extra, args.issue_id) : null;
      if (!out) throw new HttpError(404, 'No issue with that id in the latest report. Call list_issues again: ids can change after a new crawl.');
      return clean({ project: p.domain, report_day: b.report.day, ...out, note: UNTRUSTED_NOTE });
    }
    throw new HttpError(400, 'Unknown tool');
  };
}
