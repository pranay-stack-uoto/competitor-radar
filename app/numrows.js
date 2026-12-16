'use client';
import { Fragment, useState } from 'react';

// A table of numbers where any row can be opened to see what the problem is and how to fix it. Keeps reports short: numbers first, words on
// demand. Each row: { key, cells: [...], detail }. Clicking anywhere on the row (or the arrow button, or Enter/Space on it) opens its detail.
// When printing, every row's detail is printed too (the PDF should not hide the explanations).
export function NumTable({ columns, rows, empty = 'Nothing to show.' }) {
  const [open, setOpen] = useState(() => new Set());
  if (!rows.length) return <div className="card pad empty">{empty}</div>;
  const toggle = (k) => setOpen((s) => { const n = new Set(s); if (n.has(k)) n.delete(k); else n.add(k); return n; });
  const allOpen = rows.every((r) => open.has(r.key));
  return (
    <div className="card tbl-wrap numtable">
      <div className="no-print numtable-bar"><button className="ghost small" onClick={() => setOpen(allOpen ? new Set() : new Set(rows.map((r) => r.key)))}>{allOpen ? 'Collapse all' : 'Expand all'}</button></div>
      <table>
        <thead><tr><th className="chev" aria-label="Details" />{columns.map((c) => <th key={c.key} className={c.num ? 'r' : undefined}>{c.label}</th>)}</tr></thead>
        <tbody>
          {rows.map((r) => {
            const isOpen = open.has(r.key);
            return (
              <Fragment key={r.key}>
                <tr className={'numrow' + (isOpen ? ' open' : '')} onClick={() => toggle(r.key)}>
                  <td className="chev"><button type="button" className="chev-btn" aria-expanded={isOpen} aria-label={isOpen ? 'Hide details' : 'Show details'} onClick={(e) => { e.stopPropagation(); toggle(r.key); }}>{isOpen ? '−' : '+'}</button></td>
                  {r.cells.map((c, i) => <td key={i} className={columns[i] && columns[i].num ? 'r' : undefined}>{c}</td>)}
                </tr>
                <tr className={'numdetail' + (isOpen ? ' open' : '')}><td /><td colSpan={columns.length}>{r.detail}</td></tr>
              </Fragment>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

// The explanation shown inside an opened row, always in the same order so people learn where to look.
export function Detail({ problem, fix, steps, pages, extra, action, heading = 'What is wrong' }) {
  return (
    <div className="detail">
      {problem && <div><div className="detail-h">{heading}</div><p>{problem}</p></div>}
      {(fix || (steps && steps.length > 0)) && <div><div className="detail-h">How to fix it</div>{fix && <p>{fix}</p>}{steps && steps.length > 0 && <ol>{steps.map((s) => <li key={s}>{s}</li>)}</ol>}</div>}
      {pages && pages.length > 0 && <div><div className="detail-h">Where</div><ul className="detail-pages">{pages.slice(0, 12).map((p) => <li key={p}>{p}</li>)}</ul>{pages.length > 12 && <div className="sub">and {pages.length - 12} more</div>}</div>}
      {extra}
      {action && <div style={{ marginTop: 8 }}>{action}</div>}
    </div>
  );
}
