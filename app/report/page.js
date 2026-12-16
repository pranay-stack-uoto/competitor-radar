'use client';
import { useEffect, useMemo, useState } from 'react';
import { siteRecord, buildFindings } from '@/lib/industry';
import { gbpSummary } from '@/lib/gbp';
import Link from 'next/link';
import { sb } from '@/lib/supabase-browser';
import { loadProjectData } from '@/lib/data';
import { AREAS, EFFORT, buildPlan, sectorSummary } from '@/lib/recommendations';
import { competitorPlaybook, contentGaps, techAudit, buildBrief, attachTargets } from '@/lib/report';
import { markDone, undoDone } from '@/lib/fixes';
import { gscInsights } from '@/lib/gscView';
import { Nav, ScoreRing, Change, Radar, BarList, Trend, tone } from '../components';
import { NumTable, Detail } from '../numrows';
import { AUDIT_FIX } from '@/lib/explain';
import { robotsCompare } from '@/lib/robotsCompare';
import { contactTable, contactsCsv } from '@/lib/contacts';

const csvCell = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
const COLORS = ['#94a3b8', '#f59e0b', '#14b8a6', '#ec4899', '#8b5cf6'];
const save = (name, text, type) => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; a.click(); };

export default function Report() {
  const [d, setD] = useState(null);
  const [ai, setAi] = useState(null);
  const [aiBusy, setAiBusy] = useState(false);
  const [aiMsg, setAiMsg] = useState('');
  const [collecting, setCollecting] = useState(false);
  const [sel, setSel] = useState('all');
  const [actArea, setActArea] = useState('all');
  useEffect(() => { loadProjectData().then((r) => { if (r) { setD(r); setAi(r.report?.summary?.ai || null); } }); }, []);

  // If this site's stored scores predate detailed profiles, collect them now so the report is specific, not generic.
  const needsDetail = !!d?.me && (!d.me.details?.profile || d.others.slice().sort((a, b) => b.overall - a.overall).slice(0, 3).some((o) => !o.details?.profile));
  useEffect(() => {
    if (!needsDetail || !d) return;
    let stop = false;
    (async () => {
      setCollecting(true);
      for (let i = 0; i < 12 && !stop; i++) {
        const t = (await sb().auth.getSession()).data.session?.access_token;
        const r = await fetch('/api/project/nudge', { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${t}` }, body: JSON.stringify({ projectId: d.project.id, rescan: i === 0 }) });
        const j = await r.json().catch(() => ({}));
        if (!j.pending) break;
      }
      const fresh = await loadProjectData();
      if (fresh && !stop) { setD(fresh); setAi(fresh.report?.summary?.ai || ai); }
      setCollecting(false);
    })();
    return () => { stop = true; };
  }, [!!needsDetail, d?.project?.id]);

  const model = useMemo(() => {
    if (!d?.me) return null;
    const rows = (d.me.details?.keywords?.extra?.rows || []).map((r) => {
      const best = {};
      for (const h of d.serp.filter((x) => x.keyword === r.keyword)) best[h.domain] = Math.min(best[h.domain] ?? 99, h.position);
      return { ...r, mineBest: best[d.project.domain] ?? null, top: Object.entries(best).filter(([dom]) => dom !== d.project.domain).sort((a, b) => a[1] - b[1]).slice(0, 3) };
    });
    return { keywordRows: rows, playbook: competitorPlaybook(d.me, d.others, d.serp, d.project.domain), gaps: contentGaps(d.me, d.others, d.project.domain), audit: techAudit(d.me.details?.profile) };
  }, [d]);

  async function generateAi(force) {
    setAiBusy(true); setAiMsg('');
    const t = (await sb().auth.getSession()).data.session?.access_token;
    const r = await fetch('/api/report/insights', { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${t}` }, body: JSON.stringify({ projectId: d.project.id, force }) });
    const j = await r.json();
    setAiBusy(false);
    if (r.ok) { setAi(j.ai); return j.ai; }
    setAiMsg(j.error || 'Could not generate insights.');
    return null;
  }

  const nav = <><button className="ghost small" onClick={() => window.print()}>Download PDF</button><Link className="btn ghost small" href="/dashboard">Back</Link></>;
  if (!d) return <><Nav right={nav} /><div className="wrap"><div className="skeleton" style={{ height: 300 }} /></div></>;
  if (!d.report || !d.me) return <><Nav right={nav} /><div className="wrap"><div className="card empty">Your first report is still being prepared. Come back in a few minutes.</div></div></>;

  const { project, report, me, actions, best, avg, others, hist } = d;
  const { keywordRows, playbook, gaps, audit } = model;
  const ind = (() => {
    try {
      const mineRec = siteRecord(project.domain, me.overall, me.details?.profile);
      const rest = others.map((o) => siteRecord(o.domain, o.overall, o.details?.profile)).filter(Boolean);
      return buildFindings(mineRec, rest, (d.industry || []).filter((h) => h.day < report.day));
    } catch { return { benchmark: null, findings: [] }; }
  })();
  const gbp = (() => {
    try {
      const doms = [{ domain: project.domain, name: project.name && project.name !== project.domain ? project.name : project.domain.split('.')[0], isMe: true }, ...others.slice(0, 8).map((o) => ({ domain: o.domain, name: o.domain.split('.')[0], isMe: false }))];
      return gbpSummary(d.maps?.rows, d.maps?.prevRows, doms, { now: d.maps?.day, prev: d.maps?.prevDay });
    } catch { return null; }
  })();
  const voiceNow = (d.industry || []).find((h) => h.day === report.day)?.voice || {};
  const voicePrev = [...(d.industry || [])].reverse().find((h) => h.day < report.day && h.voice && Object.keys(h.voice).length)?.voice || {};
  const sov = Object.keys(voiceNow).length ? (report.summary.board || []).filter((b) => voiceNow[b.domain] && voiceNow[b.domain].pairs).slice(0, 8).map((b) => { const v = voiceNow[b.domain], pv = voicePrev[b.domain]; const pc = (x) => Math.round((x.top3 / x.pairs) * 100); return { domain: b.domain, isMe: b.is_me, top3: pc(v), top10: Math.round((v.top10 / v.pairs) * 100), pairs: v.pairs, change: pv && pv.pairs ? pc(v) - pc(pv) : null }; }).sort((a, b) => b.top3 - a.top3 || b.top10 - a.top10) : [];
  const vitalsRows = [{ domain: project.domain, isMe: true, v: me.details?.profile?.vitals }, ...others.slice(0, 6).map((o) => ({ domain: o.domain, isMe: false, v: o.details?.profile?.vitals }))].filter((r) => r.v);
  const kv = report?.summary?.keywordVolumes && Object.keys(report.summary.keywordVolumes).length ? report.summary.keywordVolumes : null;
  const s = report.summary;
  const mine = s.board.find((b) => b.is_me);
  const leader = s.board[0];
  const plan = buildPlan(actions);
  const totalGain = Math.round(actions.reduce((a, x) => a + x.gain, 0) * 10) / 10;
  const potential = Math.min(100, Math.round((Number(me.overall) + totalGain) * 10) / 10);
  const byArea = (k) => actions.filter((a) => a.area === k);
  const hasProfiles = playbook.some((p) => p.hasProfile);
  const access = robotsCompare([me, ...[...others].sort((a, b) => b.overall - a.overall)].map((o) => ({ domain: o === me ? project.domain : o.domain, is_me: o === me, profile: o.details?.profile })));
  const contacts = contactTable([me, ...[...others].sort((a, b) => b.overall - a.overall)].map((o) => ({ domain: o === me ? project.domain : o.domain, name: o === me && project.name !== project.domain ? project.name : null, is_me: o === me, profile: o.details?.profile })), d.maps?.rows);
  const sourceOf = (dom) => d.comps.find((c) => c.domain === dom)?.source || 'discovered';
  const scoredList = [...others].sort((a, b) => b.overall - a.overall);
  const scoredSet = new Set(others.map((o) => o.domain));
  const waitingList = d.comps.filter((c) => c.status === 'active' && !scoredSet.has(c.domain)).slice(0, 30);
  const selRow = sel === 'all' ? null : others.find((o) => o.domain === sel) || null;

  const radarSeries = [
    { name: `${project.domain} (you)`, color: '#4f46e5', bold: true, values: { seo: me.seo, geo: me.geo, local: me.local, keywords: me.keywords } },
    ...playbook.slice(0, 3).map((p, i) => ({ name: p.domain, color: COLORS[i + 1], values: p.scores })),
  ];
  const days = [...new Set(hist.map((h) => h.day))].sort();
  const trendSeries = s.board.slice(0, 5).map((b, i) => ({ name: b.is_me ? `${b.domain} (you)` : b.domain, color: b.is_me ? '#4f46e5' : COLORS[i % COLORS.length], bold: b.is_me, points: Object.fromEntries(hist.filter((h) => h.domain === b.domain).map((h) => [h.day, Number(h.overall)])) }));

  function downloadCsv() {
    const head = ['Priority', 'Area', 'Action', 'Why it matters', 'How to fix', 'Effort', 'Current score', 'Best competitor', 'Estimated overall gain'];
    const lines = actions.map((a, i) => [i + 1, AREAS[a.area].label, a.title, a.why, a.how.join(' | '), EFFORT[a.effort], a.current, a.best ?? '', a.gain].map(csvCell).join(','));
    save(`${project.domain}-action-plan-${report.day}.csv`, [head.map(csvCell).join(','), ...lines].join('\n'), 'text/csv');
  }
  const withTargets = attachTargets(actions, me.details?.profile, keywordRows, project.locations);
  const gscIns = gscInsights(d.gsc.snap, project.keywords);
  const doneSet = new Set(d.fixLog.map((l) => l.check_name));
  const toggleDone = async (a) => { if (doneSet.has(a.check)) await undoDone(project.id, a.check); else await markDone(project.id, a, me, d.latestDay); const fresh = await loadProjectData(); if (fresh) setD(fresh); };
  const brief = (aiData) => buildBrief({ project, report, me, actions: withTargets, playbook, gaps, audit, keywordRows, ai: aiData ?? ai, gscIns, gscSnap: d.gsc.snap });
  async function downloadBrief() {
    // The brief is only specific to this business once the AI advice exists, so write it first if needed.
    let data = ai;
    if (!data) { setAiMsg('Writing advice for your business first, about 30 seconds…'); data = await generateAi(false); if (data) setAiMsg(''); }
    save(`${project.domain}-claude-brief-${report.day}.md`, brief(data), 'text/markdown');
  }
  const downloadJson = () => save(`${project.domain}-report-data-${report.day}.json`, JSON.stringify({ site: project.domain, date: report.day, scores: Object.fromEntries(Object.keys(AREAS).map((k) => [k, me[k]])), overall: me.overall, rank: s.myRank, leaderboard: s.board, actions, competitors: playbook, contentGaps: gaps, audit, keywords: keywordRows, ai }, null, 1), 'application/json');
  async function copyBrief() { let data = ai; if (!data) { setAiMsg('Writing advice for your business first…'); data = await generateAi(false); } await navigator.clipboard.writeText(brief(data)); setAiMsg('Brief copied. Paste it into Claude or any AI assistant.'); }

  let n = 0;
  const H = (t) => <h2>{++n}. {t}</h2>;

  return (
    <>
      <Nav right={nav} />
      <div className="wrap"><div className="report">
        <div className="page-head">
          <div>
            <div className="sub">Competitor Radar · Improvement report</div>
            <h1>{project.domain}</h1>
            <div className="sub">Prepared {report.day} · {project.keywords.length} keywords · {project.locations.join(', ')} · {s.total - 1} competitors</div>
          </div>
          <div className="no-print" style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button onClick={() => window.print()}>Download PDF</button>
            <button className="ghost" onClick={downloadBrief}>AI brief (.md)</button>
            <button className="ghost" onClick={copyBrief}>Copy AI brief</button>
            <button className="ghost" onClick={downloadCsv}>Actions (CSV)</button>
            <button className="ghost" onClick={downloadJson}>All data (JSON)</button>
          </div>
        </div>
        {collecting && <div className="note no-print"><span className="spinner" style={{ width: 14, height: 14, marginRight: 8, verticalAlign: -2 }} />Collecting page-level detail about your site and top competitors. This takes 1 to 3 minutes and the report fills in as it finishes.</div>}
        {aiMsg && <div className="note no-print">{aiMsg}</div>}

        <div className="rep-sec">
          {H('Where you stand')}
          <div className="card pad hero">
            <ScoreRing value={Number(me.overall)} />
            <div className="hero-text">
              <div className="rank-big">#{s.myRank} of {s.total} <Change v={mine?.rankChange} /></div>
              <p className="sub" style={{ marginTop: 6 }}>
                {s.myRank === 1 ? `You lead the ${s.total - 1} competitors we compared. The actions below protect and extend that lead.` : `The leader, ${leader.domain}, scores ${leader.overall}. You score ${me.overall}, so you are ${Math.round((leader.overall - me.overall) * 10) / 10} points behind.`}
              </p>
              <p style={{ marginBottom: 0 }}>Completing the {actions.length} actions in this report could lift your score to about <b>{potential}</b>.</p>
            </div>
          </div>
          <div className="grid g2" style={{ marginTop: 16 }}>
            <div className="card pad"><h3>You against the top competitors</h3><Radar series={radarSeries} /></div>
            <div className="card pad"><h3>Overall score by site</h3><div style={{ height: 8 }} />
              <BarList items={s.board.slice(0, 10).map((b) => ({ label: b.domain + (b.is_me ? ' (you)' : ''), value: b.overall, highlight: b.is_me, color: b.is_me ? 'var(--accent)' : undefined }))} /></div>
          </div>
        </div>

        <div className="rep-sec">
          {H('Scorecard by area')}
          <div className="no-print" style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap', marginBottom: 12 }}>
            <label htmlFor="cmp" style={{ margin: 0 }}>Compare with</label>
            <select id="cmp" value={sel} onChange={(e) => setSel(e.target.value)} style={{ maxWidth: 420 }}>
              <option value="all">All competitors (best and average)</option>
              <optgroup label={`Scored competitors (${scoredList.length})`}>
                {scoredList.map((o) => <option key={o.domain} value={o.domain}>{o.domain} · {Math.round(o.overall)} · {sourceOf(o.domain) === 'manual' ? 'added by you' : 'found by AI'}</option>)}
              </optgroup>
              {waitingList.length > 0 && <optgroup label={`Waiting to be scored (${waitingList.length})`}>
                {waitingList.map((c) => <option key={c.domain} value="" disabled>{c.domain} · {c.source === 'manual' ? 'added by you' : 'found by AI'}</option>)}
              </optgroup>}
            </select>
          </div>
          <div className="card tbl-wrap"><table>
            <thead><tr><th>Area</th><th className="r">You</th>{selRow ? <><th className="r">{selRow.domain}</th><th className="r">Difference</th></> : <><th className="r">Best competitor</th><th className="r">Average</th></>}<th>Reading</th></tr></thead>
            <tbody>
              {[['overall', { label: 'Overall', blurb: 'Weighted score across all four areas.' }], ...Object.entries(AREAS)].map(([k, a]) => {
                const mineV = Number(me[k]);
                const themV = selRow ? Number(selRow[k]) : null;
                const diff = selRow ? Math.round((mineV - themV) * 10) / 10 : null;
                return (
                  <tr key={k} style={k === 'overall' ? { fontWeight: 600 } : undefined}>
                    <td><b>{a.label}</b><div className="sub" style={{ fontSize: 12, whiteSpace: 'normal', fontWeight: 400 }}>{a.blurb}</div></td>
                    <td className="r"><b style={{ color: tone(mineV) }}>{Math.round(mineV)}</b></td>
                    {selRow ? <><td className="r">{Math.round(themV)}</td><td className="r"><span className={diff > 0 ? 'up' : diff < 0 ? 'down' : 'muted'}>{diff > 0 ? '+' : ''}{diff}</span></td></> : <><td className="r">{k === 'overall' ? Math.round(Math.max(...others.map((o) => o.overall), 0)) : Math.round(best[k])}</td><td className="r">{k === 'overall' ? Math.round(others.reduce((x, o) => x + Number(o.overall), 0) / (others.length || 1)) : Math.round(avg[k])}</td></>}
                    <td style={{ whiteSpace: 'normal', minWidth: 200 }} className="sub">
                      {selRow ? (diff > 0 ? `You lead ${selRow.domain} by ${diff} points here.` : diff < 0 ? `${selRow.domain} leads you by ${Math.abs(diff)} points here.` : 'Level with this competitor.') : (k === 'overall' ? '' : sectorSummary(k, mineV, best[k], avg[k]))}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table></div>
          {selRow && <p className="sub no-print" style={{ marginTop: 8 }}>{selRow.domain} is ranked #{(s.board.find((b) => b.domain === selRow.domain)?.rank) ?? '–'} and was {sourceOf(selRow.domain) === 'manual' ? 'added by you' : 'found by AI'}.</p>}
        </div>

        <div className="rep-sec">
          {H('Strategy summary')}
          {ai ? (
            <details className="card pad">
              <summary style={{ cursor: 'pointer' }}><b>Written summary</b> <span className="sub">· click to read</span></summary>
              <p style={{ marginTop: 10 }}>{ai.summary}</p>
              {ai.competitorMoves?.length > 0 && <><h3>What the leaders are doing</h3><ul className="howto">{ai.competitorMoves.map((m) => <li key={m.domain}><b>{m.domain}:</b> {m.insight}</li>)}</ul></>}
              <div className="no-print" style={{ marginTop: 10 }}><button className="ghost small" disabled={aiBusy} onClick={() => generateAi(true)}>{aiBusy ? 'Writing…' : 'Regenerate'}</button></div>
            </details>
          ) : (
            <div className="card pad no-print" style={{ display: 'flex', gap: 14, alignItems: 'center', flexWrap: 'wrap' }}>
              <div style={{ flex: 1, minWidth: 220 }}><h3>Get AI-written advice</h3><div className="sub">A plain-language strategy, content ideas to publish, and rewritten page titles and descriptions based on your data. Takes about 30 seconds.</div></div>
              <button disabled={aiBusy} onClick={() => generateAi(false)}>{aiBusy ? 'Writing…' : 'Generate AI insights'}</button>
            </div>
          )}
        </div>

        <div className="rep-sec">
          {H('Actions, ranked by impact')}
          <div className="no-print" style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 10 }}>
            {[['all', 'All'], ...Object.entries(AREAS).map(([k, a]) => [k, a.label])].map(([k, l]) => <button key={k} className={'small' + (actArea === k ? '' : ' ghost')} onClick={() => setActArea(k)}>{l} ({k === 'all' ? actions.length : byArea(k).length})</button>)}
          </div>
          <NumTable empty="No major gaps found. Keep content fresh."
            columns={[{ key: 'n', label: '#', num: true }, { key: 't', label: 'Action' }, { key: 'a', label: 'Area' }, { key: 'y', label: 'You', num: true }, { key: 'b', label: 'Best rival', num: true }, { key: 'g', label: 'Gain', num: true }, { key: 'e', label: 'Effort' }, { key: 's', label: 'Status' }]}
            rows={(actArea === 'all' ? actions : byArea(actArea)).map((x) => withTargets.find((w) => w.check === x.check) || x).map((a, i) => ({ key: a.check,
              cells: [i + 1, a.title, AREAS[a.area].label, a.current ?? '–', a.best ?? '–', <span className="up">+{a.gain}</span>, EFFORT[a.effort], doneSet.has(a.check) ? <span className="pill good">Done</span> : <span className="pill neutral">To do</span>],
              detail: <Detail problem={a.why} steps={a.how} pages={(a.targets || []).map((t) => [t.url, t.note || (t.words != null ? `${t.words} words` : '')].filter(Boolean).join(' · '))}
                action={<button className="small no-print" onClick={(e) => { e.stopPropagation(); toggleDone(a); }}>{doneSet.has(a.check) ? 'Undo done' : 'Mark done'}</button>} /> }))} />
        </div>


        {ind.benchmark && ind.findings.length > 0 && (
          <div className="rep-sec">
            {H('Technical findings vs your market')}
            <p className="sub">You against the top 3 ({ind.benchmark.topSites.join(', ')}) and the median of {ind.benchmark.sites} competitors, from our crawl of up to 40 pages per site. Click a finding for the problem and the fix.</p>
            <NumTable
              columns={[{ key: 'f', label: 'Finding' }, { key: 'y', label: 'You', num: true }, { key: 't', label: 'Top 3', num: true }, { key: 'm', label: 'Market', num: true }, { key: 's', label: 'Severity' }, { key: 'tr', label: 'Since last crawl' }]}
              rows={ind.findings.map((f) => { const e = f.evidence[0] || {}; return { key: f.id, cells: [f.title, e.yours ?? '–', e.topPerformers ?? '–', e.market ?? '–', <span className={'pill ' + (f.severity === 'high' ? 'bad' : f.severity === 'medium' ? 'warn' : 'neutral')}>{f.severity}</span>, f.trend ? (f.trend.direction === 'closing' ? '▼ closing' : f.trend.direction === 'widening' ? '▲ widening' : '● steady') : '–'],
                detail: <Detail problem={f.why} fix={f.fix} pages={(f.pages || []).map((p) => `${p.url} (${p.note})`)}
                  extra={f.evidence.length > 1 ? <div><div className="detail-h">Other measurements</div><ul className="detail-pages">{f.evidence.slice(1).map((x) => <li key={x.label}>{x.label}: you {x.yours} · top 3 {x.topPerformers} · market {x.market}</li>)}</ul></div> : null} /> }; })} />
          </div>
        )}

        {(sov.length > 0 || gbp || vitalsRows.length > 0) && (
          <div className="rep-sec">
            {H('Share of voice, Google Maps and Core Web Vitals')}
            {sov.length > 0 && <>
              <h3>Share of voice in Google results</h3>
              <p className="sub">Out of {sov[0].pairs} tracked searches (keyword and city), in how many each site is in Google's top 3 and top 10. Positions are refreshed weekly.</p>
              <div className="card tbl-wrap" style={{ marginBottom: 14 }}><table>
                <thead><tr><th>Site</th><th className="r">In top 3</th><th className="r">In top 10</th><th className="r">Change in top 3 since last check</th></tr></thead>
                <tbody>{sov.map((r) => <tr key={r.domain}><td>{r.domain}{r.isMe && <> <span className="pill neutral">you</span></>}</td><td className="r"><b>{r.top3}%</b></td><td className="r">{r.top10}%</td><td className="r">{r.change === null ? <span className="muted">–</span> : r.change === 0 ? '0' : `${r.change > 0 ? '+' : ''}${r.change} pts`}</td></tr>)}</tbody>
              </table></div></>}
            {gbp && <>
              <h3>Google Business Profile and Maps</h3>
              <p className="sub">Read from Google Maps on {gbp.day}{gbp.prevDay ? `, compared with ${gbp.prevDay}` : ''}. Rating, reviews, category and Maps position are what Google shows publicly; reply rate and review topics are not available to us.</p>
              <div className="card tbl-wrap" style={{ marginBottom: 14 }}><table>
                <thead><tr><th>Business</th><th className="r">Rating</th><th className="r">Reviews</th><th className="r">New reviews / week</th><th className="r">In Maps top 3</th><th>Category</th></tr></thead>
                <tbody>{[gbp.me, ...gbp.others].filter(Boolean).map((r) => <tr key={r.domain}><td style={{ whiteSpace: 'normal' }}>{r.name || r.domain}{r.isMe && <> <span className="pill neutral">you</span></>}<div className="sub" style={{ fontSize: 12 }}>{r.domain}</div></td>
                  <td className="r">{r.found && r.rating != null ? r.rating : <span className="muted">{r.found ? '–' : 'not found'}</span>}</td><td className="r">{r.reviews ?? <span className="muted">–</span>}</td><td className="r">{r.reviewsPerWeek ?? <span className="muted">–</span>}</td>
                  <td className="r">{r.pairs ? `${r.top3} of ${r.pairs}` : '–'}</td><td className="sub">{r.category || ''}</td></tr>)}</tbody>
              </table></div>
              {gbp.findings.length > 0 && <NumTable columns={[{ key: 'f', label: 'Google Business Profile finding' }, { key: 's', label: 'Severity' }]}
                rows={gbp.findings.map((f) => ({ key: f.id, cells: [f.title, <span className={'pill ' + (f.severity === 'high' ? 'bad' : f.severity === 'medium' ? 'warn' : 'neutral')}>{f.severity}</span>], detail: <Detail problem={f.why} fix={f.fix} /> }))} />}</>}
            {vitalsRows.length > 0 && <>
              <h3>Core Web Vitals (home page, mobile)</h3>
              <p className="sub">Google's thresholds for a good experience: LCP up to 2.5 s, CLS up to 0.1, INP up to 200 ms. "Real users" figures come from Chrome's field data when the site has enough visits; otherwise a lab test is shown.</p>
              <div className="card tbl-wrap" style={{ marginBottom: 14 }}><table>
                <thead><tr><th>Site</th><th className="r">LCP</th><th className="r">CLS</th><th className="r">INP</th><th>Source</th></tr></thead>
                <tbody>{vitalsRows.map((r) => { const cell = (v, fmtv, rating) => v == null ? <span className="muted">–</span> : <span className={'pill ' + (rating === 'good' ? 'good' : rating === 'poor' ? 'bad' : 'warn')}>{fmtv(v)}</span>; return <tr key={r.domain}><td>{r.domain}{r.isMe && <> <span className="pill neutral">you</span></>}</td>
                  <td className="r">{cell(r.v.lcp, (v) => (v / 1000).toFixed(1) + ' s', r.v.rating?.lcp)}</td><td className="r">{cell(r.v.cls, (v) => v.toFixed(2), r.v.rating?.cls)}</td><td className="r">{cell(r.v.inp, (v) => Math.round(v) + ' ms', r.v.rating?.inp)}</td><td className="sub">{r.v.source}</td></tr>; })}</tbody>
              </table></div></>}
          </div>
        )}
        <div className="rep-sec">
          {H('Competitor contact details')}
          <p className="sub">Public business details from Google Maps and each website. How many people contacted a business is private to them and is not shown or estimated.</p>
          <div className="no-print" style={{ marginBottom: 10 }}><button className="ghost small" onClick={() => save(`${project.domain}-contacts-${report.day}.csv`, contactsCsv(contacts), 'text/csv')}>Download contacts (CSV)</button></div>
          <NumTable empty="No sites read yet."
            columns={[{ key: 'w', label: 'Website' }, { key: 'p', label: 'Phone' }, { key: 'r', label: 'Rating', num: true }, { key: 'n', label: 'Reviews', num: true }]}
            rows={contacts.map((c) => ({ key: c.domain,
              cells: [c.you ? <b>{c.domain} (you)</b> : c.domain, c.maps_phone || c.website_phones?.[0] || '–', c.rating ?? '–', c.reviews ?? '–'],
              detail: <Detail heading="Details" problem={[c.maps_name && `Listed on Google Maps as "${c.maps_name}"${c.category ? ` (${c.category})` : ''}.`, c.address ? `Address: ${c.address} (from ${c.address_from}).` : 'No address found yet.', c.maps_phone ? `Phone on Maps: ${c.maps_phone}.` : 'No phone on Maps.', c.website_phones === null ? 'The website has not been read since contacts were added.' : c.website_phones.length ? `Phones on website: ${c.website_phones.join(', ')}.` : 'No clickable phone number found on the website.'].filter(Boolean).join(' ')} /> }))} />
        </div>

        <div className="rep-sec">
          {H('Who lets search and AI bots in')}
          <p className="sub">From each site's robots.txt at its last crawl. "Search and answers" bots decide whether a site can be listed or cited by Google, ChatGPT, Claude or Perplexity. Blocking "training" bots does not affect that. Only the home page is judged.</p>
          <NumTable empty="No sites read yet."
            columns={[{ key: 'w', label: 'Website' }, { key: 'r', label: 'robots.txt' }, { key: 's', label: 'Search and answer bots blocked', num: true }, { key: 't', label: 'Training bots blocked', num: true }]}
            rows={access.map((a) => ({ key: a.domain,
              cells: [a.you ? <b>{a.domain} (you)</b> : a.domain, !a.checked ? 'not read yet' : a.has_robots_txt ? 'yes' : 'not found', a.checked ? <span className={a.blocked_search_and_answers.length ? 'down' : 'up'}>{a.blocked_search_and_answers.length}</span> : '–', a.checked ? a.blocked_training.length : '–'],
              detail: <Detail heading="What we found"
                problem={!a.checked ? 'This site has not been read since this check was added.' : !a.blocked_search_and_answers.length && !a.blocked_training.length ? 'No search or AI bot is blocked from the home page.' : `Blocked search and answer bots: ${a.blocked_search_and_answers.join(', ') || 'none'}. Blocked training bots: ${a.blocked_training.join(', ') || 'none'}.`}
                fix={!a.checked ? null : a.you ? (a.blocked_search_and_answers.length ? `Edit your robots.txt and remove the "Disallow: /" rule that applies to ${a.blocked_search_and_answers.join(', ')}, so you can be listed and cited.` : null) : (a.blocked_search_and_answers.length ? 'This competitor is shutting out some answer engines. Make sure you allow them: it is a chance to be the business that gets cited.' : null)}
                pages={[...(a.sitemaps || []).map((u) => `Sitemap: ${u}`)]}
                extra={a.sitemaps && !a.sitemaps.length ? <div className="sub">No sitemap is listed in this robots.txt.</div> : null}
                action={<a className="no-print" href={a.robots_url} target="_blank" rel="noopener noreferrer">Open their robots.txt</a>} /> }))} />
        </div>

        <div className="rep-sec">
          {H('What your top competitors are doing')}
          {!hasProfiles && <div className="note">Detailed competitor profiles appear after the next daily run. Click "Find new competitors" on the dashboard to collect them now. Until then this section uses score differences only.</div>}
          <p className="sub">Their scores against yours (red = ahead of you). Click a competitor for what they do better and how to answer it.</p>
          <NumTable empty="No competitor data yet."
            columns={[{ key: 'd', label: 'Competitor' }, { key: 'o', label: 'Overall', num: true }, ...Object.entries(AREAS).map(([k, a]) => ({ key: k, label: a.label, num: true })), { key: 'w', label: 'Words / page', num: true }, { key: 'f', label: 'FAQ pages', num: true }]}
            rows={playbook.map((c) => ({ key: c.domain, cells: [c.domain, Math.round(c.overall), ...Object.keys(AREAS).map((k) => <span className={c.scores[k] > Math.round(me[k]) ? 'down' : undefined}>{c.scores[k]}</span>), c.facts ? c.facts.avgWords : '–', c.facts ? c.facts.faqPages : '–'],
              detail: <Detail problem={c.tips.length ? 'What they do better than you:' : 'No clear advantage over you in the data collected so far.'} steps={c.tips} pages={c.topPages.map((p) => `${p.title || p.url} (${p.words} words)`)} /> }))} />
        </div>

        <div className="rep-sec">
          {H('Content to create')}
          {gaps.length > 0 && <NumTable
            columns={[{ key: 't', label: 'Topic competitors cover and you do not' }, { key: 'n', label: 'Rivals covering it', num: true }]}
            rows={gaps.map((g) => ({ key: g.phrase, cells: [g.phrase, g.sites], detail: <Detail problem={`At least ${g.sites} competitors have pages about "${g.phrase}" and none of your titles or headings mention it, so you cannot appear for those searches.`} fix={`Publish a page or article about "${g.phrase}" that is more complete than theirs (process, cost factors, materials, a real project, questions answered). Link to it from a related service page.`} pages={[`${g.example.title || ''} ${g.example.url}`.trim(), `Covered by: ${g.competitors.join(', ')}`]} /> }))} />}
          {ai?.contentIdeas?.length > 0 && <div style={{ marginTop: 14 }}><NumTable
            columns={[{ key: 't', label: 'Page or article to publish' }, { key: 'k', label: 'Target keyword' }]}
            rows={ai.contentIdeas.map((c) => ({ key: c.title, cells: [c.title, c.keyword], detail: <Detail problem="Written by AI from your data; check it before publishing." fix={c.outline} /> }))} /></div>}
          {!gaps.length && !ai?.contentIdeas?.length && <div className="card pad sub">Generate the AI insights above to get a list of content ideas, or wait for competitor profiles from the next run.</div>}
        </div>



        <div className="rep-sec">
          {H('Keyword opportunities')}
          <p className="sub">Who owns each search today, and how well your site targets it. Click a keyword for what to do.</p>
          <NumTable empty="No keywords tracked yet."
            columns={[{ key: 'k', label: 'Keyword' }, { key: 'c', label: 'Coverage', num: true }, ...(kv ? [{ key: 'v', label: 'Searches / month', num: true }] : []), { key: 'p', label: 'Your position', num: true }, ...(gscIns ? [{ key: 'g', label: 'Real position', num: true }] : []), { key: 'l', label: 'Leader' }]}
            rows={keywordRows.map((r) => ({ key: r.keyword, cells: [r.keyword, <span style={{ color: tone(r.coverage) }}>{r.coverage}%</span>,
              ...(kv ? [kv[r.keyword.toLowerCase()]?.volume == null ? '–' : kv[r.keyword.toLowerCase()].volume.toLocaleString('en-IN')] : []),
              r.mineBest ? `#${r.mineBest}` : 'not in top 10',
              ...(gscIns ? [gscIns.realRank[r.keyword] ? `${gscIns.realRank[r.keyword].position}` : '–'] : []),
              r.top.length ? `${r.top[0][0]} (#${r.top[0][1]})` : '–'],
              detail: <Detail
                problem={r.mineBest ? `You rank #${r.mineBest}. ${r.top.length ? `Ranking above or near you: ${r.top.map(([dom, p]) => `${dom} (#${p})`).join(', ')}.` : ''}` : `You are not in Google's top 10 for "${r.keyword}". ${r.top.length ? `It is owned by ${r.top.map(([dom, p]) => `${dom} (#${p})`).join(', ')}.` : ''} Your pages cover ${r.coverage}% of what this search is about.`}
                fix={r.coverage < 50 ? `Build a page dedicated to "${r.keyword}": put the phrase in the title, the H1 and the first paragraph, add the service details, prices or process, photos of real work and 4 to 6 questions buyers ask, then link to it from your home page and related pages.` : r.mineBest && r.mineBest <= 3 ? 'You are near the top. Keep the page fresh, add reviews that mention this service and place, and earn a few links from local sites.' : `Strengthen your best page for "${r.keyword}": a clearer title and H1 with the phrase and the city, more depth than the pages ranking above you, internal links to it from related pages, and reviews that mention the service.`}
                pages={r.bestPage ? [r.bestPage] : []} /> }))} />
        </div>

        {gscIns && (
          <div className="rep-sec">
            {H('Real search performance (Google Search Console)')}
            <p className="sub">{d.gsc.snap.range.start} to {d.gsc.snap.range.end}: {d.gsc.snap.totals.clicks} clicks, {d.gsc.snap.totals.impressions} impressions, average position {d.gsc.snap.totals.position}.</p>
            {[['Close to page one (positions 8 to 20)', gscIns.strike], ['Ranking in the top 10 but rarely clicked', gscIns.lowCtr]].map(([t, rows]) => rows.length > 0 && (
              <div className="card tbl-wrap" key={t} style={{ marginBottom: 14 }}><div style={{ padding: '14px 16px 0' }}><h3>{t}</h3></div><table>
                <thead><tr><th>Search</th><th className="r">Position</th><th className="r">Impressions</th><th className="r">Clicks</th></tr></thead>
                <tbody>{rows.map((r) => <tr key={r.query}><td style={{ whiteSpace: 'normal' }}>{r.query}</td><td className="r">{r.position}</td><td className="r">{r.impressions}</td><td className="r">{r.clicks}</td></tr>)}</tbody></table></div>))}
          </div>
        )}

        {ai?.rewrites?.length > 0 && (
          <div className="rep-sec">
            {H('Rewritten titles and descriptions')}
            <div className="card pad">{ai.rewrites.map((r) => (
              <div className="action" key={r.url}><div style={{ minWidth: 0 }}><div className="sub" style={{ fontSize: 12, wordBreak: 'break-all' }}>{r.url}</div><h3>{r.title}</h3><div className="sub">{r.description}</div></div></div>))}</div>
          </div>
        )}

        <div className="rep-sec">
          {H('Technical SEO audit')}
          {!audit ? <div className="note">The technical audit appears after your next daily run, or click "Find new competitors" on the dashboard to collect it now.</div> : (
            <>
              <div className="grid g4" style={{ marginBottom: 14 }}>
                {[['Pages read', audit.totals.pages], ['In sitemap', audit.totals.sitemap], ['Avg words', audit.totals.avgWords], ['FAQ pages', audit.totals.faqPages]].map(([l, v]) => <div key={l} className="card sector"><div className="sub">{l}</div><div className="sector-score">{v}</div></div>)}
              </div>
              <NumTable empty="No issues found on the pages we read."
                columns={[{ key: 'i', label: 'Issue' }, { key: 'n', label: 'Pages', num: true }, { key: 'p', label: 'Share of pages', num: true }]}
                rows={[...audit.issues.map((it) => ({ key: it.id, cells: [it.label, it.count, `${Math.round((it.count / Math.max(1, audit.totals.pages)) * 100)}%`], detail: <Detail problem={AUDIT_FIX[it.id]?.problem || it.label} fix={AUDIT_FIX[it.id]?.fix} pages={it.examples} /> })),
                  ...(audit.duplicateTitles.length ? [{ key: 'dup-titles', cells: ['Pages sharing a title', audit.duplicateTitles.reduce((n, x) => n + x.urls.length, 0), '–'], detail: <Detail problem="Several pages use exactly the same title, so Google cannot tell them apart and they compete with each other." fix="Give each page its own title that names what that page is about (service, place) in 30 to 65 characters." pages={audit.duplicateTitles.map((x) => `"${x.title}" on ${x.urls.length} pages`)} /> }] : [])]} />
              <div className="sub" style={{ margin: '10px 0', fontSize: 12.5 }}>Structured data found: {audit.totals.schemaTypes.join(', ') || 'none'} · llms.txt: {audit.totals.llmsTxt ? 'yes' : 'no'} · robots.txt: {audit.totals.robotsTxt ? 'yes' : 'no'}</div>
              <details className="no-print"><summary className="sub" style={{ cursor: 'pointer' }}>Page-by-page numbers ({audit.pages.length} pages)</summary>
              <div className="card tbl-wrap" style={{ marginTop: 8 }}><table>
                <thead><tr><th>Page</th><th className="r">Title len</th><th className="r">Meta len</th><th className="r">H1</th><th className="r">Words</th><th className="r">Inlinks</th><th className="r">Ms</th></tr></thead>
                <tbody>{audit.pages.map((p) => (
                  <tr key={p.url}><td style={{ maxWidth: 280, overflow: 'hidden', textOverflow: 'ellipsis' }} title={p.url}>{p.url.replace(/^https?:\/\/(www\.)?[^/]+/, '') || '/'}</td>
                    <td className="r" style={{ color: !p.title || p.title.length > 65 || p.title.length < 30 ? 'var(--bad)' : undefined }}>{p.title.length}</td>
                    <td className="r" style={{ color: !p.descLen || p.descLen < 70 || p.descLen > 160 ? 'var(--bad)' : undefined }}>{p.descLen}</td>
                    <td className="r" style={{ color: p.h1.length !== 1 ? 'var(--bad)' : undefined }}>{p.h1.length}</td>
                    <td className="r" style={{ color: p.words < 300 ? 'var(--warn)' : undefined }}>{p.words}</td><td className="r">{p.inlinks}</td><td className="r">{p.ms}</td></tr>))}</tbody>
              </table></div></details>
            </>
          )}
        </div>

        <div className="rep-sec">
          {H('Your 30-day plan')}
          {plan.map((items, w) => items.length > 0 && (
            <div className="week" key={w}>
              <h3>Week {w + 1}{w === 0 ? ' · Quick wins' : w === 3 ? ' · Bigger builds' : ''}</h3>
              <ul className="howto">{items.map((a) => <li key={a.check}><b>{a.title}</b> <span className="muted">({AREAS[a.area].label}, +{a.gain} pts)</span></li>)}</ul>
            </div>))}
        </div>

        <div className="rep-sec">
          {H('Competitor snapshot and trend')}
          <div className="card tbl-wrap" style={{ marginBottom: 14 }}><table>
            <thead><tr><th>#</th><th>Site</th><th className="r">Overall</th><th className="r">SEO</th><th className="r">AI</th><th className="r">Local</th><th className="r">Keywords</th></tr></thead>
            <tbody>{s.board.map((r) => <tr key={r.domain} className={r.is_me ? 'me' : ''}><td>{r.rank}</td><td>{r.domain}{r.is_me ? ' (you)' : ''}</td><td className="r"><b>{r.overall}</b></td><td className="r">{Math.round(r.seo)}</td><td className="r">{Math.round(r.geo)}</td><td className="r">{Math.round(r.local)}</td><td className="r">{Math.round(r.keywords)}</td></tr>)}</tbody>
          </table></div>
          {days.length > 1 ? <div className="card pad"><h3>Score over time</h3><Trend series={trendSeries} days={days} /></div> : <div className="sub">The trend chart appears after your second daily report.</div>}
        </div>

        <div className="card pad no-print" style={{ marginBottom: 20 }}>
          <h3>Use this report with an AI assistant</h3>
          <div className="sub">Download "AI brief (.md)" and paste it into Claude or any AI assistant. It works for any website platform. If the assistant can reach your site (a CMS or builder such as WordPress, Shopify, Wix or Webflow, a code repository, or a browser session) it makes the changes. If not, it writes a copy-and-paste change sheet for you or your developer. The brief lists each task, the exact pages and current values, competitor benchmarks and what done looks like. Review before publishing.</div>
        </div>

        <p className="sub" style={{ fontSize: 12 }}>
          How scores work: each site's public pages are crawled and scored 0 to 100 in four areas, then combined (SEO 30%, AI visibility 25%, Local 20%, Keywords 25%). Competitors are discovered from Google results, Google Maps and well-known names in your industry. Backlink and domain-authority data are not included. Estimated gains are indicative. Report generated {report.day}.
        </p>
      </div></div>
    </>
  );
}

