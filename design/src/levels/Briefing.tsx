import './levels.css';
import type { ReactNode } from 'react';
import type { LevelScene } from '../fixtures/levels';
import { answer, capital, felt, type Journey, list, purpose, sentence, sight } from './reading';
import { Asks, CopyText, LOGO, NoData, Since, StateWord, useScene, useTeiaFont, who } from './shared';

function Item({ title, side, children }: { title: string; side?: ReactNode; children: ReactNode }) {
  return <section className="item"><h2>{title}</h2><div className="item-text">{children}</div><div className="item-side">{side}</div></section>;
}
const Name = ({ j }: { j: Journey }) => <a href={`#${j.name}`} onClick={e => e.preventDefault()}>{capital(j.name)}</a>;

/** Direction 2. A page somebody could have written: one column of sentences, what backs them in the margin. */
export function Briefing({ scene }: { scene: LevelScene }) {
  useTeiaFont();
  const { reading, now } = useScene(scene);
  const said = answer(reading), pick = (...states: string[]) => reading.journeys.filter(j => states.includes(j.state));
  const bad = pick('failing', 'degraded'), unsure = pick('unknown'), fine = pick('working', 'partly');
  return (
    <div className="briefing">
      <div className="briefing-bar">{LOGO}<b>teia</b><span className="grow" /><span className="quiet">{new Date(now).toLocaleString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })}</span><CopyText reading={reading} now={now} /></div>
      <main>
        <h1>{said.first}</h1>
        {said.then ? <p className="lead">{said.then}</p> : null}
        {bad.length ? <Item title="What is wrong">{bad.map(j => (
          <div className="para" key={j.name}><p><Name j={j} /> is {j.state}. {felt(j)} {sentence(j)} {purpose(j) ? <>It gets in the way of “{purpose(j)}”. </> : null}</p><p className="margin">{who(j, now)}</p></div>
        ))}</Item> : null}
        <Item title="What teia does not know">
          <div className="para"><p>{sight(reading)}</p><p className="margin">{reading.sourcesDown.length ? 'A source is down.' : 'Every source answered.'}</p></div>
          {unsure.map(j => <div className="para" key={j.name}><p><Name j={j} />: {sentence(j)}</p><p className="margin">{who(j, now)}</p></div>)}
        </Item>
        {fine.length ? <Item title={bad.length || unsure.length ? 'The rest' : 'Journeys'}>
          {fine.length > 8 ? <>
            <div className="para"><p>Seen end to end and working: {pick('working').map((j, i) => <span key={j.name}>{i ? ', ' : ''}<Name j={j} /></span>)}.</p><p className="margin">{pick('working').length} journeys</p></div>
            {pick('partly').length ? <div className="para"><p>No problem in the parts teia sees: {pick('partly').map((j, i) => <span key={j.name}>{i ? ', ' : ''}<Name j={j} /></span>)}.</p><p className="margin">{pick('partly').length} journeys</p></div> : null}
          </> : fine.map(j => <div className="para" key={j.name}><p><Name j={j} />. {sentence(j)}</p><p className="margin"><StateWord state={j.state} /></p></div>)}
        </Item> : null}
        {reading.ways.length ? <Item title="Where calls come in">{reading.ways.map(j => <div className="para" key={j.name}><p>Through {j.name}, calls reach {list(j.parts.slice(1).map(p => p.id), 5)}.</p><p className="margin">{j.parts.length} parts</p></div>)}</Item> : null}
        <Item title="To decide or ask for"><Asks reading={reading} /></Item>
        <Item title={reading.since ? 'Since last week' : 'What changed'}><Since since={reading.since} /><NoData /></Item>
      </main>
    </div>
  );
}
