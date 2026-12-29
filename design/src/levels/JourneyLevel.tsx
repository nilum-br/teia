import './levels.css';
import { Fragment, type ReactNode, useId } from 'react';
import type { LevelScene } from '../fixtures/levels';
import { HatchDefs } from '../proposals/Marks';
import { capital, count, felt, type Journey, list, type Part, plain, purpose, sentence, STATE_WORD } from './reading';
import { Answer, ago, StateWord, useScene, useTeiaFont } from './shared';
import { Stitch } from './Strand';

const SAY = { seen: '', blind: 'Out of sight', declared: 'Only declared', outside: 'Third party' };

function Knot({ part, into, hatch, onMap }: { part: Part; into?: string; hatch: string; onMap?: (subject: string) => void }) {
  return (
    <button type="button" className={`knot ${part.health} ${into ?? ''}`} onClick={() => onMap?.(part.id)}>
      <svg width="22" height="46" aria-hidden="true"><Stitch part={part} x={1} y={23} w={20} h={34} tall={44} hatch={hatch} /></svg>
      <span><b>{part.id}</b><small>{[part.reason && part.health !== 'healthy' ? capital(plain(part.reason)) : SAY[part.sight], part.team && `Team ${part.team}`].filter(Boolean).join('. ')}</small></span>
    </button>
  );
}

/** What the calls into a part from an earlier step look like: its own piece of thread. */
function intoOf(journey: Journey, part: Part, depth: number) {
  const before = new Set(journey.parts.filter(p => p.depth < depth).map(p => p.id));
  const calls = journey.links.filter(e => e.to === part.id && before.has(e.from));
  if (!calls.length) return 'loose';
  return calls.some(e => e.health === 'failing') ? 'into-failing' : calls.some(e => e.health === 'degraded') ? 'into-degraded' : calls.every(e => e.state === 'stale') ? 'into-silent' : 'into';
}

/** The strand, opened: the same marks in the same order, now with names. It turns to run down a narrow screen. */
function OpenStrand({ journey, onMap }: { journey: Journey; onMap?: (subject: string) => void }) {
  const hatch = useId(), steps = [...Map.groupBy(journey.parts, p => p.depth)].sort(([a], [b]) => a - b);
  return (
    <div className="open-strand">
      <svg width="0" height="0" aria-hidden="true"><HatchDefs id={hatch} /></svg>
      {steps.map(([at, parts], i) => (
        <Fragment key={at}>
          {i ? <i className="thread" /> : null}
          <div className={i ? 'step after' : 'step'}>{parts.map(p => <Knot key={p.id} part={p} into={i ? intoOf(journey, p, at) : undefined} hatch={hatch} onMap={onMap} />)}</div>
        </Fragment>
      ))}
    </div>
  );
}

function Fact({ title, children }: { title: string; children: ReactNode }) { return <section><h2>{title}</h2>{children}</section>; }

/** Level 2: one journey. Who to talk to, where the trail ends, and what teia cannot say about it. */
export function JourneyLevel({ scene, name, onUp, onMap }: { scene: LevelScene; name: string; onUp?: () => void; onMap?: (subject?: string) => void }) {
  useTeiaFont();
  const { reading, now } = useScene(scene), j = reading.journeys.find(x => x.name === name);
  if (!j) return <p role="alert" className="prototype-failure">No journey called {name} in this scene.</p>;
  const said = { failing: 'is failing', degraded: 'is degraded', unknown: ': teia cannot tell', partly: ' shows no problem in sight', working: 'is working' }[j.state];
  const first = `${capital(j.name)}${said.startsWith(':') ? '' : ' '}${said.trim()}.`, why = purpose(j);
  const teams = [...Map.groupBy(j.parts.filter(p => p.sight !== 'outside'), p => p.team ?? '')].sort(([a], [b]) => Number(b === j.cause?.team) - Number(a === j.cause?.team));
  const others = j.cause ? reading.journeys.filter(o => o !== j && o.parts.some(p => p.id === j.cause?.id)) : [];
  return (
    <div className="level">
      <Answer crumbs={<nav aria-label="Level"><button type="button" onClick={onUp}>All journeys</button><span aria-hidden="true">/</span><b aria-current="page">{capital(j.name)}</b></nav>}
        first={first} then={j.cause ? `${felt(j) ?? ''} ${sentence(j)}${why ? ` It gets in the way of “${why}”.` : ''}` : j.state === 'working' ? sentence(j) : ''}
        sight={j.blind.length ? `teia sees ${j.inside - j.blind.length} of ${j.inside} parts of ${j.name} first-hand. It cannot see inside ${list(j.blind.map(p => p.id))}.` : `teia sees all ${j.inside} parts of ${j.name} first-hand.`}
        tools={<button type="button" className="tool main" onClick={() => onMap?.(j.cause?.id)}>{j.cause ? `Open the map at ${j.cause.id}` : 'Open the map'}</button>} />
      <main>
        <section><div className="section-head"><h2>What a call goes through</h2><StateWord state={j.state} /></div><OpenStrand journey={j} onMap={onMap} /></section>
        <div className="three">
          <Fact title={j.cause ? 'Where the trail ends' : 'Trouble'}>
            {j.cause ? <>
              <ol className="trail">
                {j.trail.map(s => <li key={`${s.from}${s.to}`}><b>{s.from} → {s.to}</b><span>{s.purpose ? `“${s.purpose}”. ` : ''}{s.errorRate === undefined ? 'Failures are not measured.' : s.errorRate ? `${Math.round(s.errorRate * 100)}% of calls fail.` : 'No failed calls.'}</span></li>)}
                <li className={j.cause.reason.health}><b>{j.cause.part}</b><span>{capital(plain(j.cause.reason))}.</span></li>
              </ol>
              <p className="quiet">It is where teia stops finding a deeper reason, not a proven cause.</p>
            </> : <p>{STATE_WORD[j.state]}. {j.state === 'working' ? 'No part is past its health rule.' : sentence(j)}</p>}
          </Fact>
          <Fact title="Who to ask">
            <ul className="plain-list">{teams.map(([team, parts]) => <li key={team}><b>{team ? `Team ${team}` : 'No team named'}</b>: {list(parts.map(p => p.id), 6)}</li>)}</ul>
            <p>{j.cause ? j.cause.since ? `Failing for ${ago(j.cause.since, now)}.`.replace('Failing', STATE_WORD[j.state]) : 'teia did not see it start.' : null}{others.length ? ` ${j.cause?.part} also serves ${list(others.map(o => o.name))}.` : ''}</p>
          </Fact>
          <Fact title="Where files and traffic disagree">
            {j.undeclared.length + j.silent.length ? <ul className="plain-list">
              {j.undeclared.map(e => <li key={`${e.from}${e.to}`}><button type="button" className="link" onClick={() => onMap?.(`${e.from}->${e.to}`)}>{e.from} → {e.to}</button>: happens, and nobody declared it.</li>)}
              {j.silent.map(e => <li key={`${e.from}${e.to}`}><button type="button" className="link" onClick={() => onMap?.(`${e.from}->${e.to}`)}>{e.from} → {e.to}</button>: declared, and not seen while teia was watching.</li>)}
            </ul> : <p>Nowhere in this journey. {count(j.links.length, 'call')} compared.</p>}
          </Fact>
        </div>
      </main>
    </div>
  );
}
