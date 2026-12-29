import TeiaUI from 'teia-ui';
import { type CSSProperties, type ReactNode, useEffect, useId, useState } from 'react';
import { type LevelScene, SCENES } from '../fixtures/levels';
import { HatchDefs } from '../proposals/Marks';
import { themes } from '../teia/tokens';
import { type Core, type Difference, type Journey, type Reading, read, type State, STATE_WORD, asText } from './reading';

const core = TeiaUI.core as unknown as Core;
export const LOGO = <svg viewBox="0 0 20 20" width="24" height="24" fill="none" strokeLinejoin="miter" aria-hidden="true"><path d="M10 1.5V18.5M2.64 5.75L17.36 14.25M2.64 14.25L17.36 5.75" stroke="#5b94ff" strokeOpacity=".7" strokeWidth=".9" /><path d="M10 1.5L17.36 5.75V14.25L10 18.5L2.64 14.25V5.75ZM10 5.75L13.68 7.88V12.13L10 14.25L6.32 12.13V7.88Z" stroke="#c9d0ee" /><path d="M2.64 14.25L6.32 12.13L10 14.25V10L17.36 5.75" stroke="#a9f549" strokeWidth="1.8" /><circle cx="10" cy="10" r="2" fill="#a9f549" stroke="#020f59" strokeWidth=".8" /></svg>;
const BAR = themes.bar as CSSProperties;

/** A scene and what it says, read once per visit so ages do not jump while somebody is reading. */
export function useScene(scene: LevelScene) {
  const [data] = useState(() => { const s = SCENES[scene](); return { ...s, now: Date.now() }; });
  const [reading] = useState(() => read(core, data.snapshot, data));
  return { ...data, reading, by: (label: string) => read(core, data.snapshot, { ...data, label }) };
}
/** Loads the component's own font, as it does when it mounts. */
export function useTeiaFont() {
  useEffect(() => { TeiaUI.mount(document.createElement('div'), { mode: 'panel', flow: false, storageKey: 'design-font' }).destroy(); }, []);
}

const GLYPH: Record<State, ReactNode> = {
  failing: <path d="M4.5 4.5L11.5 11.5M11.5 4.5L4.5 11.5" stroke="var(--failing)" strokeWidth="2.6" />,
  degraded: <path d="M8 2.5L14 13H2Z" fill="var(--degraded)" stroke="var(--degraded)" strokeLinejoin="round" />,
  unknown: <path d="M8 2.5A5.5 5.5 0 1 1 8 13.5A5.5 5.5 0 1 1 8 2.5" stroke="var(--stale)" strokeWidth="1.6" strokeDasharray="3 2.4" />,
  partly: <path d="M2 5.5H14V10.5H2Z" stroke="var(--hatch)" />,
  working: <path d="M1 8H15" stroke="currentColor" strokeWidth="2" />,
};
export function StateWord({ state }: { state: State }) {
  const id = useId();
  return (
    <span className={`state ${state}`}>
      <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true"><HatchDefs id={id} />{state === 'partly' ? <rect x="2" y="5.5" width="12" height="5" fill={`url(#${id})`} /> : null}{GLYPH[state]}</svg>
      {STATE_WORD[state]}
    </span>
  );
}

export const ago = (iso: string, now: number) => {
  const minutes = Math.max(1, Math.round((now - Date.parse(iso)) / 60_000));
  return minutes < 60 ? `${minutes} min` : `${Math.floor(minutes / 60)} h ${minutes % 60} min`;
};
export const day = (iso: string) => new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'long' });

/** Who and since when. What teia does not know is said, not left out. */
export function who(j: Journey, now: number): string {
  if (!j.cause) return j.teams.length ? `${j.teams.length === 1 ? 'Team' : 'Teams'} ${j.teams.join(', ')}.` : 'No part of it names a team.';
  return `${j.cause.team ? `Team ${j.cause.team}` : `${j.cause.part} names no team`}. ${j.cause.since ? `For ${ago(j.cause.since, now)}.` : 'teia did not see it start.'}`;
}

/** The navy band every level opens with: where you are, the answer, and how far teia sees. */
export function Answer({ crumbs, first, rest, sight, tools }: { crumbs: ReactNode; first: string; rest?: string; sight: string; tools?: ReactNode }) {
  const id = useId();
  return (
    <header className="answer" style={BAR}>
      <div className="answer-bar">{LOGO}{crumbs}<span className="grow" />{tools}</div>
      <h1 tabIndex={-1}>{first}</h1>
      {rest ? <p className="then">{rest}</p> : null}
      <p className="sight"><svg width="26" height="14" aria-hidden="true"><HatchDefs id={id} /><rect x=".5" y=".5" width="25" height="13" rx="2" fill={`url(#${id})`} stroke="var(--hatch)" /></svg><span>{sight}</span></p>
    </header>
  );
}

export function CopyText({ reading, now }: { reading: Reading; now: number }) {
  const [said, setSaid] = useState('');
  const copy = async () => {
    try { await navigator.clipboard.writeText(asText(reading, new Date(now).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' }))); setSaid('Copied'); }
    catch { setSaid('The browser did not allow it'); }
  };
  return <><button type="button" className="tool" onClick={copy}>{said || 'Copy as text'}</button><span className="only-heard" role="status">{said}</span></>;
}

export function Asks({ reading, most = 4 }: { reading: Reading; most?: number }) {
  const [all, setAll] = useState(false);
  const shown = all ? reading.asks : reading.asks.slice(0, most);
  if (!shown.length) return <p className="quiet">Nothing to decide from what teia sees.</p>;
  return (
    <>
      <ol className="asks">{shown.map(a => <li key={a.what}><b>{a.what}</b><span>{a.why}</span></li>)}</ol>
      {shown.length < reading.asks.length ? <button type="button" className="choice" onClick={() => setAll(true)}>Show {reading.asks.length - shown.length} more</button> : null}
    </>
  );
}

export function Since({ since }: { since?: Difference }) {
  if (!since) return <p className="quiet">No earlier round is stored, so there is nothing to compare. Turn history on (<code>history.directory</code>) to see this.</p>;
  return (
    <>
      {since.lines.length ? <ul className="plain-list">{since.lines.map(l => <li key={l}>{l}</li>)}</ul> : <p>Nothing differs.</p>}
      <p className="quiet">Two stored rounds, {day(since.at)} and now. What came and went in between is not shown.</p>
    </>
  );
}

export const NoData = () => <p className="quiet no-data">Not here, because teia has no data for it: customers affected, revenue, service targets and deploys.</p>;
