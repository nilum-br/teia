import './proposals.css';
import { Fragment, useId } from 'react';
import { DAYS, ledger, type Remembered } from '../fixtures/ledger';
import { Page } from '../system/Page';
import { HatchDefs, Mark } from './Marks';

const pct = (days: number) => `${days / DAYS * 100}%`;
const WORDS = { seen: 'seen', silent: 'silent while teia was watching', dark: 'teia could not see the caller', absent: 'not known yet' };

/** The map's line, stretched over time: the same marks, read from left to right. */
function Memory({ call }: { call: Remembered }) {
  const hatch = useId();
  let day = 0;
  const parts = call.stretches.map(s => { const from = day; day += s.days; return { ...s, from }; });
  const firstSeen = parts.find(p => p.kind === 'seen');
  const said = call.stretches.length > 8 ? 'a burst of calls every day' : call.stretches.map(s => `${WORDS[s.kind]} for ${s.days} days`).join(', then ');
  return (
    <svg role="img" aria-label={`${call.from} to ${call.to}: ${said}`}>
      <HatchDefs id={hatch} />
      {parts.map(p => (
        <Fragment key={p.from}>
          {p.kind === 'seen' ? <line x1={pct(p.from)} x2={pct(p.from + p.days)} y1="15" y2="15" stroke="var(--ink-2)" strokeWidth="2.5" /> : null}
          {p.kind === 'silent' ? <line x1={pct(p.from)} x2={pct(p.from + p.days)} y1="15" y2="15" stroke="var(--stale)" strokeWidth="1.5" strokeDasharray="5 4" /> : null}
          {p.kind === 'dark' ? <rect x={pct(p.from)} width={pct(p.days)} y="4" height="22" rx="2" fill={`url(#${hatch})`} stroke="var(--hatch)" /> : null}
        </Fragment>
      ))}
      {!call.declared && firstSeen ? (
        <svg x={pct(firstSeen.from)} y="0" width="30" height="30" overflow="visible">
          <rect x="12" y="6" width="18" height="18" rx="3" fill="var(--bg)" stroke="var(--ink-2)" strokeWidth="1.2" /><path d="M16 15H26M21 10V20" stroke="var(--ink)" strokeWidth="1.6" strokeLinecap="round" />
        </svg>
      ) : null}
    </svg>
  );
}

export function SilenceLedger({ only }: { only: 'all' | 'silent' }) {
  const rows = only === 'all' ? ledger : ledger.filter(c => c.declared && c.stretches.at(-1)?.kind !== 'seen');
  return (
    <Page title="Proposal: the silence ledger" lead="“Can we delete this declaration?” needs more than no traffic. It needs to know whether teia was looking. Each line of the map is stretched over two weeks here, so silence and blindness stop looking alike.">
      <p className="proposal-note">Not in the product. It needs snapshot history, which teia already stores when <code>history.directory</code> is set, and a summary of it per call.</p>
      <ul className="key">
        <li><Mark kind="seen" />seen</li><li><Mark kind="declared" />silent while teia was watching</li><li><Mark kind="blind" />teia could not see the caller</li><li><Mark kind="undeclared" />first seen, declared nowhere</li>
      </ul>
      <div className="ledger">
        <div className="ledger-row ledger-days"><span>Call</span><span><span>14 days ago</span><span>7 days ago</span><span>now</span></span><span>What it proves</span></div>
        {rows.map(c => (
          <div className="ledger-row" key={`${c.from}->${c.to}`}>
            <div><b>{c.from} → {c.to}</b><small>{c.declared ? c.every ? `declared, ${c.every}` : 'declared' : 'not declared'}</small></div>
            <Memory call={c} />
            <div><b>{c.verdict}</b><small>{c.because}</small></div>
          </div>
        ))}
      </div>
    </Page>
  );
}
