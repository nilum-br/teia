import './proposals.css';
import { useId, useMemo, useState } from 'react';
import { blind } from '../fixtures/shop';
import { Page } from '../system/Page';
import { HatchDefs, Mark } from './Marks';

// What stays unknown, and what would change it. A datastore calls nobody: what
// teia misses there is who else connects, and it can ask only PostgreSQL today.
const UNKNOWN: Record<string, { now: string; then?: string }> = {
  service: { now: 'Anything else it calls is unknown.', then: 'With an SDK, a sidecar or an eBPF probe, teia would see what it calls. Nobody can say yet what that is.' },
  database: { now: 'Who else connects to it is unknown.', then: 'With a monitoring login, teia would list every client connected to it, known or not.' },
  cache: { now: 'Who else uses it is unknown, and teia has no explorer for it yet.' },
  queue: { now: 'Who else uses it is unknown, and teia has no explorer for it yet.' },
};
const rate = (v: number) => `${v >= 100 ? v.toFixed(0) : v.toFixed(1)} calls/s`;

export function Shoreline({ open }: { open: string[] }) {
  const [opened, setOpened] = useState(() => new Set(open));
  const hatch = useId();
  const { rows, total } = useMemo(() => {
    const s = blind();
    const rows = s.nodes.filter(n => n.visibility === 'partial' && n.kind !== 'external' && n.kind !== 'unknown').map(n => {
      const callers = s.edges.filter(e => e.to === n.id && e.observed);
      return { id: n.id, kind: n.kind, in: callers.reduce((sum, e) => sum + (e.requestRate ?? 0), 0), callers: callers.map(e => e.from), declared: s.edges.filter(e => e.from === n.id && !e.observed).map(e => e.to) };
    }).filter(r => r.in > 0).sort((a, b) => b.in - a.in);
    return { rows, total: s.edges.reduce((sum, e) => sum + (e.observed ? e.requestRate ?? 0 : 0), 0) };
  }, []);
  const dark = rows.filter(r => !opened.has(r.id));
  const lost = dark.reduce((sum, r) => sum + r.in, 0);
  const toggle = (id: string) => setOpened(old => { const next = new Set(old); if (!next.delete(id)) next.add(id); return next; });

  return (
    <Page title="Proposal: the shoreline" lead="Every map ends somewhere. This one draws where: each band is the traffic teia follows up to a component and then loses, as tall as the calls that go in. Beyond it teia knows only what a flows file promises, drawn dashed.">
      <p className="proposal-note">Not in the product. It needs nothing new: rates into blind spots, and the calls their flows files declare.</p>
      <p className="shore-total">{dark.length ? <><b>{Math.round(lost / total * 100)}% of the calls teia sees</b> ({rate(lost)}) go into {dark.length} component{dark.length === 1 ? '' : 's'} it cannot see inside.</> : <b>Every component with traffic would be seen first-hand.</b>}</p>
      <div className="shore">
        <div className="shore-row shore-head"><span>Seen first-hand: who calls</span><span>Where sight ends</span><span>What is left to know</span></div>
        {rows.map(r => {
          const isOpen = opened.has(r.id);
          return (
            <div className="shore-row" key={r.id}>
              <div className="shore-in"><span>{r.callers.join(', ')}</span><small>{rate(r.in)} go in</small></div>
              <div className={`shore-band${isOpen ? ' opened' : ''}`} style={{ height: Math.round(46 + 124 * r.in / rows[0].in) }}>
                <svg className="fill" aria-hidden="true"><HatchDefs id={`${hatch}-${r.id}`} />
                  <rect x="0" y="0" width="100%" height="100%" rx="2" fill={isOpen ? 'none' : `url(#${hatch}-${r.id})`} />
                </svg>
                <div className="name"><b>{r.id}</b>{UNKNOWN[r.kind].then ? <button type="button" className="choice" aria-pressed={isOpen} aria-label={`What if teia could see inside ${r.id}?`} onClick={() => toggle(r.id)}>{isOpen ? 'If it were seen' : 'What if?'}</button> : null}</div>
              </div>
              <div className="shore-out">
                {r.declared.length ? <span><Mark kind="declared" /> {r.declared.join(', ')}</span> : null}
                <small>{isOpen ? UNKNOWN[r.kind].then : r.kind === 'service' && !r.declared.length ? 'What it calls is unknown, and nothing is declared.' : UNKNOWN[r.kind].now}</small>
              </div>
            </div>
          );
        })}
      </div>
    </Page>
  );
}
