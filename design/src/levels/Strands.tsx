import './levels.css';
import { type ReactNode, useState } from 'react';
import type { LevelScene } from '../fixtures/levels';
import { answer, borrowed, capital, felt, type Journey, purpose, type Reading, sentence, sight } from './reading';
import { Answer, Asks, CopyText, NoData, Since, StateWord, useScene, useTeiaFont, who } from './shared';
import { Strand } from './Strand';

const FEW = 8;

function Row({ journey: j, now, onOpen, prefix, team = false }: { team?: boolean; journey: Journey; now: number; onOpen?: (name: string) => void; prefix?: string }) {
  const why = purpose(j), other = team && borrowed(j), alarm = other ? undefined : felt(j);
  return (
    <li>
      <button type="button" className="strand-row" onClick={() => onOpen?.(j.name)}>
        <span className="strand-name"><b>{prefix ? `${prefix} ${j.name}` : capital(j.name)}</b>{other ? <span className="state">Depends on trouble</span> : <StateWord state={j.state} />}</span>
        <span className="strand-hold"><Strand journey={j} /></span>
        <span className="strand-words">
          {alarm ? <span className={j.incoming ? 'felt' : ''}>{alarm}</span> : null}
          <span>{other ? `Its own parts show no problem. It depends on ${j.cause?.part}, run by ${j.cause?.team ? `team ${j.cause.team}` : 'nobody teia knows'}.` : sentence(j)}{why && !other ? ` It gets in the way of “${why}”.` : ''}</span>
          <small>{who(j, now)}</small>
        </span>
      </button>
    </li>
  );
}

function Quiet({ title, journeys, onOpen }: { title: string; journeys: Journey[]; onOpen?: (name: string) => void }) {
  if (!journeys.length) return null;
  return (
    <>
      <h3>{title}</h3>
      <ul className="quiet-grid">{journeys.map(j => (
        <li key={j.name}><button type="button" onClick={() => onOpen?.(j.name)}><span>{capital(j.name)}</span><Strand journey={j} size="small" /></button></li>
      ))}</ul>
    </>
  );
}

function Field({ reading, now, onOpen, team }: { team: boolean; reading: Reading; now: number; onOpen?: (name: string) => void }) {
  const [find, setFind] = useState('');
  const large = reading.journeys.length > FEW;
  const hits = reading.journeys.filter(j => `${j.name} ${j.teams.join(' ')} ${j.parts.map(p => p.id).join(' ')}`.includes(find.trim().toLowerCase()));
  const loud = large ? hits.filter(j => ['failing', 'degraded', 'unknown'].includes(j.state)) : hits;
  return (
    <>
      {large ? <label className="find">Find a journey, a team or a part<input value={find} onChange={e => setFind(e.target.value)} type="search" /></label> : null}
      <ul className="strands">{loud.map(j => <Row key={j.name} team={team} journey={j} now={now} onOpen={onOpen} />)}</ul>
      {large ? <>
        <Quiet title={`No problem in sight, with parts out of sight: ${hits.filter(j => j.state === 'partly').length}`} journeys={hits.filter(j => j.state === 'partly')} onOpen={onOpen} />
        <Quiet title={`Working, seen end to end: ${hits.filter(j => j.state === 'working').length}`} journeys={hits.filter(j => j.state === 'working')} onOpen={onOpen} />
        {hits.length ? null : <p>No journey, team or part has “{find}” in its name.</p>}
      </> : null}
    </>
  );
}

const MARKS: Array<[string, ReactNode]> = [
  ['a part teia sees first-hand', <rect key="a" x="8" y="1" width="11" height="18" rx="2" fill="var(--ink-2)" />],
  ['a part it cannot see inside', <g key="b"><rect x="8.5" y="1.5" width="10" height="17" rx="2" fill="none" stroke="var(--hatch)" /><path d="M9 9L16 2M9 16L18 7M13 18L18 13" stroke="var(--hatch)" /></g>],
  ['a part only declared', <rect key="c" x="8.5" y="1.5" width="10" height="17" rx="2" fill="none" stroke="var(--stale)" strokeDasharray="3 2" />],
  ['calls, in the order they are made', <path key="d" d="M0 10H28" stroke="var(--ink-2)" strokeWidth="1.5" />],
];

function FirstJourney({ reading, onLabel }: { reading: Reading; onLabel: (label: string) => void }) {
  return (
    <section className="first-journey">
      <div>
        <h2>Name your first journey</h2>
        <p>A journey is what somebody comes to do, such as paying for a basket. Put one label on each service that takes part. Databases, queues and third parties join by themselves.</p>
        <pre><code>{'labels:\n  journey: checkout'}</code></pre>
      </div>
      {reading.labels.length ? <div>
        <h2>Or borrow a label you already have</h2>
        <p>These say who runs a service or where, not what it is for, so read the result with care.</p>
        <p className="choices">{reading.labels.map(l => <button type="button" className="choice" key={l} onClick={() => onLabel(l)}>Group by {l}</button>)}</p>
      </div> : null}
    </section>
  );
}

/** Direction 1. The answer in words, then every journey as a thread of the same web the map shows. */
export function Strands({ scene, team = false, onOpen, onMap }: { scene: LevelScene; team?: boolean; onOpen?: (journey: string) => void; onMap?: () => void }) {
  useTeiaFont();
  const { reading, now, by } = useScene(scene);
  const [label, setLabel] = useState(team ? 'team' : 'journey');
  const shown = label === 'journey' ? reading : by(label);
  const said = answer(reading);
  const hasTeams = reading.declared && reading.noTeam.length < reading.inside;
  return (
    <div className="level">
      <Answer crumbs={<b>All journeys</b>} first={said.first} rest={said.rest} sight={sight(reading)}
        tools={<><span className="when">Updated 4 s ago</span><CopyText reading={reading} now={now} /><button type="button" className="tool" onClick={onMap}>Whole map</button></>} />
      <main>
        {reading.declared ? null : <FirstJourney reading={reading} onLabel={setLabel} />}
        <section>
          <div className="section-head">
            <h2>{label === 'team' ? 'What each team runs and depends on' : label !== 'journey' ? `By ${label}, a stand-in for journeys` : reading.declared ? 'Your journeys' : 'Where calls come in'}</h2>
            {hasTeams ? <div role="group" aria-label="Group by" className="choices">{['journey', 'team'].map(l => <button type="button" className="choice" key={l} aria-pressed={label === l} onClick={() => setLabel(l)}>By {l}</button>)}</div> : null}
          </div>
          {shown.declared ? <Field team={label === 'team'} reading={shown} now={now} onOpen={label === 'journey' ? onOpen : undefined} />
            : <ul className="strands">{shown.ways.map(j => <Row key={j.name} journey={j} now={now} prefix="Through" />)}</ul>}
          <ul className="marks">{MARKS.map(([text, mark]) => <li key={text}><svg width="28" height="20" aria-hidden="true">{mark}</svg>{text}</li>)}</ul>
        </section>
        <div className="two">
          <section><h2>To decide or ask for</h2><Asks reading={reading} /></section>
          <section><h2>{reading.since ? 'Since last week' : 'What changed'}</h2><Since since={reading.since} /><NoData /></section>
        </div>
      </main>
    </div>
  );
}
