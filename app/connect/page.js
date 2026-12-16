'use client';
import { useEffect, useState } from 'react';
import { sb } from '@/lib/supabase-browser';
import { Nav } from '../components';

// Make and revoke personal API keys (migration 0028) and show how to add Competitor Radar to Claude. The key is shown once, here, and
// never again: the server keeps only its hash.
export default function Connect() {
  const [keys, setKeys] = useState(null);
  const [name, setName] = useState('Claude');
  const [crawl, setCrawl] = useState(false);
  const [fresh, setFresh] = useState(null);
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const [origin, setOrigin] = useState('');

  async function call(body) {
    const t = (await sb().auth.getSession()).data.session?.access_token;
    if (!t) { window.location.href = '/login'; return {}; }
    const r = await fetch('/api/keys', { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${t}` }, body: JSON.stringify(body) });
    return { ok: r.ok, ...(await r.json().catch(() => ({}))) };
  }
  async function load() {
    const { data: s } = await sb().auth.getSession();
    if (!s.session) { window.location.href = '/login'; return; }
    const { data, error } = await sb().from('api_keys').select('id,name,prefix,scope,created_at,last_used_at,revoked_at').order('created_at', { ascending: false });
    setKeys(error ? [] : data || []);
  }
  useEffect(() => { setOrigin(window.location.origin); load(); }, []);

  async function create(e) {
    e.preventDefault(); setBusy(true); setMsg(''); setFresh(null);
    const r = await call({ action: 'create', name, scope: crawl ? 'crawl' : 'read' });
    setBusy(false);
    if (!r.ok) { setMsg(r.error || 'Could not create the key.'); return; }
    setFresh(r.key); load();
  }
  async function revoke(id) {
    const r = await call({ action: 'revoke', id });
    if (!r.ok) setMsg(r.error || 'Could not revoke the key.');
    load();
  }
  async function copy(text) {
    try { await navigator.clipboard.writeText(text); setMsg('Copied.'); } catch { setMsg('Select the text and copy it.'); }
  }

  const url = `${origin}/api/mcp`;
  const keyText = fresh || 'YOUR_KEY';
  const cmdPlugin = ['/plugin marketplace add pranay-stack-uoto/competitor-radar', '/plugin install competitor-radar@competitor-radar'];
  const cmdDirect = `claude mcp add --transport http competitor-radar ${url} --header "Authorization: Bearer ${keyText}"`;
  const active = (keys || []).filter((k) => !k.revoked_at);
  const day = (t) => (t ? new Date(t).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : 'never');

  return (
    <>
      <Nav />
      <div className="wrap" style={{ maxWidth: 860 }}>
        <h1>Connect to Claude</h1>
        <p className="sub">Ask Claude about your scores, competitors and fixes in plain language: "what should I fix first?", "why did I drop a rank?". Claude reads the same numbers as your report, through a personal key.</p>

        <div className="card pad" style={{ marginTop: 18 }}>
          <h2>1. Make a key</h2>
          <form onSubmit={create} style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'end' }}>
            <div style={{ flex: '1 1 220px' }}><label htmlFor="kn">Name</label><input id="kn" value={name} maxLength={60} onChange={(e) => setName(e.target.value)} /></div>
            <label style={{ display: 'flex', gap: 8, alignItems: 'center', margin: 0 }}><input type="checkbox" checked={crawl} onChange={(e) => setCrawl(e.target.checked)} style={{ width: 'auto' }} />Can start crawls (uses runs from your plan)</label>
            <button disabled={busy || !name.trim()}>{busy ? 'Making…' : 'Make key'}</button>
          </form>
          {fresh && (
            <div className="note" style={{ marginTop: 14 }}>
              <b>Copy this key now. It will not be shown again.</b>
              <div style={{ display: 'flex', gap: 8, marginTop: 8, flexWrap: 'wrap' }}><code style={{ wordBreak: 'break-all', flex: 1, minWidth: 0 }}>{fresh}</code><button className="small" onClick={() => copy(fresh)}>Copy</button></div>
            </div>
          )}
          {msg && <div className="sub" style={{ marginTop: 10 }}>{msg}</div>}
        </div>

        <div className="card pad" style={{ marginTop: 16 }}>
          <h2>2. Add it to Claude Code</h2>
          <p className="sub">Save the key where Claude Code can read it. Add this line to your shell profile (for example <code>~/.zshrc</code>), then open a new terminal:</p>
          <pre className="code">export COMPETITOR_RADAR_API_KEY={keyText}</pre>
          <p className="sub">Then install the plugin inside Claude Code:</p>
          <pre className="code">{cmdPlugin.join('\n')}</pre>
          <button className="ghost small" onClick={() => copy(cmdPlugin.join('\n'))}>Copy commands</button>
          <p className="sub" style={{ marginTop: 14 }}>Or, without the plugin, add only the connector:</p>
          <pre className="code">{cmdDirect}</pre>
          <button className="ghost small" onClick={() => copy(cmdDirect)}>Copy command</button>
          <p className="sub" style={{ marginTop: 14 }}>Connector address: <code>{url}</code>. The claude.ai website and the Claude apps need sign-in through OAuth for custom connectors, which Competitor Radar does not offer yet; use Claude Code for now.</p>
        </div>

        <div className="card pad" style={{ marginTop: 16 }}>
          <h2>Your keys</h2>
          {!keys ? <div className="skeleton" style={{ height: 60 }} /> : !keys.length ? <div className="sub">No keys yet.</div> : (
            <div className="tbl-wrap"><table>
              <thead><tr><th>Name</th><th>Key</th><th>Can</th><th>Made</th><th>Last used</th><th /></tr></thead>
              <tbody>{keys.map((k) => (
                <tr key={k.id} style={k.revoked_at ? { opacity: 0.5 } : undefined}>
                  <td>{k.name}</td><td><code>{k.prefix}…</code></td><td>{k.scope === 'crawl' ? 'read, crawl' : 'read'}</td><td>{day(k.created_at)}</td><td>{day(k.last_used_at)}</td>
                  <td className="r">{k.revoked_at ? <span className="pill neutral">Revoked</span> : <button className="ghost small" onClick={() => revoke(k.id)}>Revoke</button>}</td>
                </tr>))}</tbody>
            </table></div>
          )}
          <p className="sub" style={{ marginTop: 10 }}>{active.length} active of 10. A key sees exactly the projects you can see; if you leave an organisation, its projects disappear from your keys too. Revoke a key at once if it leaks.</p>
        </div>
      </div>
    </>
  );
}
