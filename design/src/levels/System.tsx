import './levels.css';
import { Page, Section } from '../system/Page';
import { Strand } from './Strand';
import { useScene } from './shared';

const LEVELS = [
  { name: '1. The answer', asks: 'Are our important journeys working? What do we not know?', shows: 'A sentence, one thread per journey, how far teia sees, what to decide, what changed.', leaves: 'Requests per second, percentiles, technologies, sources, names of healthy parts.', address: '/', stays: 'CTO; a manager on a normal day' },
  { name: '2. One journey', asks: 'Who should act, and on what?', shows: 'The same thread with names: teams, where the trail ends, what the failing call is for, where files and traffic disagree.', leaves: 'Every other journey, charts, controls.', address: '/?journey=checkout', stays: 'Manager; the CTO when something fails' },
  { name: '3. The map', asks: 'What does it touch, and what do I do next?', shows: 'The map that exists today, framed on the journey, with the cause selected and its evidence open.', leaves: 'Nothing. This is where every number and its source lives.', address: '/?journey=checkout&view=map&select=orders-db', stays: 'Tech lead, on call' },
];
const MOVES = [
  ['Click a thread', '1 to 2', 'The journey keeps its state, its order and its marks; names appear.'],
  ['Open the map at the cause', '2 to 3', 'The journey frame is on and the part is selected. Any part or call on level 2 opens the map at itself.'],
  ['Whole map', '1 to 3', 'For people who came for the map. It can be made the first page for one browser.'],
  ['The path at the top', '3 to 2 to 1', 'All journeys / Checkout / Map. Each name is a link up. Back in the browser does the same.'],
  ['A link', 'any', 'The address holds the level, the journey and the selection. Links to today’s map (?filter=, ?group=, ?select= and the rest) keep opening the map.'],
];

/** The system behind the screens: what each level is for, and the ways between them. */
export function System() {
  const { reading } = useScene('failing'), checkout = reading.journeys.find(j => j.name === 'checkout');
  return (
    <Page wide title="Proposal: one truth, three levels" lead="Not three dashboards and no question about your role. Everybody arrives on the same answer and goes down as far as the question needs. The numbers, the marks and the words are the same at each level.">
      <p className="proposal-note">Levels 1 and 2 are in teia at answer.html; level 3 as drawn here is not. Research, sources and open decisions are in <code>design/levels.md</code>.</p>
      <ol className="system">{LEVELS.map((l, i) => (
        <li key={l.name}>
          <h2>{l.name}</h2>
          <div className="system-art">{checkout ? i === 0 ? <div className="small-strands">{reading.journeys.map(j => <Strand key={j.name} journey={j} size="small" />)}</div> : i === 1 ? <Strand journey={checkout} /> : <MapSketch /> : null}</div>
          <dl><dt>Answers</dt><dd>{l.asks}</dd><dt>Shows</dt><dd>{l.shows}</dd><dt>Leaves out</dt><dd>{l.leaves}</dd><dt>Address</dt><dd><code>{l.address}</code></dd><dt>Who usually stops here</dt><dd>{l.stays}</dd></dl>
        </li>
      ))}</ol>
      <Section title="Ways between them"><div className="scroll-x"><table className="tokens moves"><thead><tr><th>You do</th><th>From, to</th><th>What stays</th></tr></thead><tbody>{MOVES.map(([a, b, c]) => <tr key={a}><td><b>{a}</b></td><td>{b}</td><td>{c}</td></tr>)}</tbody></table></div></Section>
      <Section title="Words for a journey’s state" about="The map calls a journey healthy as soon as one part of it is. On its own that would let silence read as good news, so the first two levels need these five.">
        <dl className="captions">
          <div><dt>Failing, Degraded</dt><dd>A part or a call inside it is past a health rule. The same rule and number as on the map.</dd></div>
          <div><dt>Cannot tell</dt><dd>teia does not see how the journey is entered, or cannot measure it there.</dd></div>
          <div><dt>No problem in sight</dt><dd>The way in is measured and healthy, and some part is out of sight.</dd></div>
          <div><dt>Working</dt><dd>Every part of ours is seen first-hand, measured and inside its rules. A third party is only ever seen from our side.</dd></div>
        </dl>
      </Section>
    </Page>
  );
}

/** The third level is the real map; this only stands for it in the diagram. */
function MapSketch() {
  return (
    <svg width="230" height="78" fill="none" aria-hidden="true" stroke="var(--ink-2)">
      <path d="M46 39C66 39 66 14 86 14M46 39H86M46 39C66 39 66 64 86 64M130 39H170" strokeWidth="1.5" /><path d="M46 39C66 39 66 64 86 64" stroke="var(--failing)" strokeWidth="2.5" />
      {[[2, 30], [86, 5], [86, 30], [170, 30]].map(([x, y]) => <rect key={`${x}${y}`} x={x} y={y} width="44" height="18" rx="3" fill="var(--card)" stroke="var(--line-2)" />)}
      <rect x="86" y="55" width="44" height="18" rx="3" fill="var(--card)" stroke="var(--failing)" strokeWidth="1.5" />
    </svg>
  );
}
