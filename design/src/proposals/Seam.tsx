import './proposals.css';
import TeiaUI from 'teia-ui';
import { useCallback, useMemo, useRef, useState } from 'react';
import type { TeiaEdge, TeiaSnapshot } from '../../../plugins/grafana/src/teia/teia-ui';
import { failing } from '../fixtures/shop';
import { mapOnly } from '../teia/Specimen';
import { type Act, TeiaMap } from '../teia/TeiaMap';
import { Page } from '../system/Page';
import { Mark } from './Marks';

/** What the flows files say by themselves: every call only declared, so every line is dashed. */
export function declaredSide(s: TeiaSnapshot): TeiaSnapshot {
  const edges = s.edges.filter(e => e.declared).map((e): TeiaEdge => ({ from: e.from, to: e.to, state: 'stale', declared: true, observed: false, health: 'unknown', signals: [], sources: ['declared'], protocol: e.protocol, port: e.port }));
  const named = new Set(edges.flatMap(e => [e.from, e.to]));
  return { ...s, edges, findings: [], changes: [], nodes: s.nodes.filter(n => named.has(n.id)).map(n => ({ id: n.id, kind: n.kind, tech: n.tech, visibility: 'none', health: 'unknown', sources: ['declared'], labels: {} })) };
}

/** What the traffic says by itself, with nobody's intent beside it. */
export function seenSide(s: TeiaSnapshot): TeiaSnapshot {
  const edges = s.edges.filter(e => e.observed).map(e => ({ ...e, state: 'ok' as const }));
  return { ...s, edges, findings: [], changes: [], drift: false, nodes: s.nodes.filter(n => n.visibility !== 'none') };
}

const nameOf = (e: TeiaEdge) => `${e.from} → ${e.to}`;

export function Seam({ start }: { start: number }) {
  const [at, setAt] = useState(start);
  const box = useRef<HTMLDivElement>(null);
  const whole = useMemo(() => failing(), []);
  const layout = useMemo(() => {
    const s = TeiaUI.core.sanitize(whole);
    return TeiaUI.core.layered(TeiaUI.core.buildView(s, TeiaUI.core.indexSnapshot(s)));
  }, [whole]);
  const left = useCallback(() => declaredSide(whole), [whole]), right = useCallback(() => seenSide(whole), [whole]);
  const bare = useCallback<Act>(root => mapOnly(root), []);
  const onlyDeclared = whole.edges.filter(e => !e.observed), onlySeen = whole.edges.filter(e => !e.declared);

  // Brings the seam to the middle of a call, read from the side that draws it.
  const goTo = (e: TeiaEdge) => {
    const frame = box.current?.getBoundingClientRect();
    const middles = [e.from, e.to].flatMap(id => [...(box.current?.querySelectorAll('.teia-host') ?? [])].map(h => h.shadowRoot?.querySelector(`.node[data-id="${id}"] .card`)).filter(x => !!x).slice(0, 1))
      .map(card => { const r = card.getBoundingClientRect(); return r.left + r.width / 2; });
    if (frame && middles.length === 2) setAt(Math.round(((middles[0] + middles[1]) / 2 - frame.left) / frame.width * 100));
  };
  const list = (edges: TeiaEdge[], kind: 'declared' | 'undeclared') => <ul>{edges.map(e => <li key={nameOf(e)}><Mark kind={kind} /> <button type="button" className="choice" onClick={() => goTo(e)}>{nameOf(e)}</button></li>)}</ul>;

  return (
    <Page wide title="Proposal: the seam" lead="Two maps of the same system lie on top of each other: the one people wrote, and the one the traffic draws. Drag the seam across. What both agree on turns from dashed to solid as it passes. What only one of them knows appears, or is gone.">
      <p className="proposal-note">Not in the product. Both sides are the real map component, and one snapshot already holds all it needs.</p>
      <div className="seam-ends"><span><b>What the flows files say</b>{whole.edges.filter(e => e.declared).length} calls declared</span><span><b>What the traffic says</b>{whole.edges.filter(e => e.observed).length} calls seen</span></div>
      <div className="seam" ref={box}>
        <div className="seam-side" style={{ clipPath: `inset(0 ${100 - at}% 0 0)` }} inert><TeiaMap id="design-seam-declared" snapshot={left} options={{ layout }} act={bare} /></div>
        <div className="seam-side" style={{ clipPath: `inset(0 0 0 ${at}%)` }} inert><TeiaMap id="design-seam-seen" snapshot={right} options={{ layout }} act={bare} /></div>
        <div className="seam-line" style={{ left: `${at}%` }} />
        <input type="range" min="0" max="100" value={at} onChange={e => setAt(Number(e.target.value))} aria-label="Where the seam is, from traffic to flows files" aria-valuetext={`${at}% of the map shows the flows files`} />
      </div>
      <div className="seam-lists">
        <section><h3>Only the flows files know</h3>{list(onlyDeclared, 'declared')}</section>
        <section><h3>Only the traffic knows</h3>{list(onlySeen, 'undeclared')}</section>
      </div>
    </Page>
  );
}
