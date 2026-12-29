import './levels.css';
import { type CSSProperties, type ReactNode, useCallback, useEffect, useRef, useState } from 'react';
import { type LevelScene, SCENES } from '../fixtures/levels';
import { type Act, press, TeiaMap } from '../teia/TeiaMap';
import { themes } from '../teia/tokens';
import { capital } from './reading';
import { Mark } from '../proposals/Marks';
import { LOGO } from './shared';

const BAR = themes.bar as CSSProperties;

function Menu({ name, children }: { name: ReactNode; children: ReactNode }) {
  const ref = useRef<HTMLDetailsElement>(null);
  const close = () => { if (ref.current) ref.current.open = false; };
  useEffect(() => {
    const outside = (e: Event) => { if (!ref.current?.contains(e.target as Node)) close(); };
    const escape = (e: KeyboardEvent) => { if (e.key === 'Escape' && ref.current?.open) { close(); ref.current.querySelector('summary')?.focus(); } };
    // Choosing something closes the menu too.
    const chosen = (e: Event) => { if (ref.current?.contains(e.target as Node) && (e.target as Element).closest('button')) close(); };
    document.addEventListener('pointerdown', outside);
    document.addEventListener('click', chosen);
    document.addEventListener('keydown', escape);
    return () => { document.removeEventListener('pointerdown', outside); document.removeEventListener('click', chosen); document.removeEventListener('keydown', escape); };
  }, []);
  return <details ref={ref} className="menu"><summary className="tool">{name}</summary><div>{children}</div></details>;
}

type Counts = { text: string; title: string }[];
const markOf = (text: string) => text.includes('blind') ? 'blind' : text.includes('not declared') ? 'undeclared' : text.includes('not seen') ? 'declared' : 'seen';

/**
 * Level 3: the real component. `proposed` hides its own header and works the
 * same controls from a shorter one, so what is proposed can be tried.
 */
export function MapLevel({ scene, journey, subject, header, onUp, onJourney }: {
  scene: LevelScene; journey?: string; subject?: string; header: 'today' | 'proposed'; onUp?: () => void; onJourney?: () => void;
}) {
  const [ui, setUi] = useState<ShadowRoot | null>(null);
  const [data] = useState(() => SCENES[scene]());
  const [counts, setCounts] = useState<Counts>([]), [steps, setSteps] = useState('0');
  const [finding, setFinding] = useState(false);
  const act = useCallback<Act>((root, controller) => {
    if (header === 'proposed') {
      const style = document.createElement('style');
      // :host raises these over the component's own rules, which hide nothing here.
      style.textContent = ':host .teia.page > header, :host .teia.page > nav.scope { display: none; } :host .teia.page { grid-template-rows: minmax(0, 1fr); } :host .teia.page > .filter-panel { top: 8px !important; max-height: calc(100% - 24px); }';
      root.append(style);
      // The map was fitted under its own header; it has more room now.
      setTimeout(() => root.querySelector<HTMLButtonElement>('#fitBtn')?.click(), 60);
    }
    setCounts([...root.querySelectorAll<HTMLElement>('#rings .ring')].map(r => ({ text: r.textContent?.trim() ?? '', title: r.title })));
    setSteps(root.querySelector('#stepsBadge')?.textContent ?? '0');
    if (subject) controller.focus(subject);
    setUi(root);
  }, [header, subject]);
  const go = (selector: string, text?: string) => { if (ui) void press(ui, selector, text); };
  /** The component's own search, typed into from here. */
  const find = (text: string) => {
    const input = ui?.querySelector<HTMLInputElement>('#search');
    if (input) { input.value = text; input.dispatchEvent(new Event('input', { bubbles: true })); }
  };
  const search = <input className="map-find" type="search" placeholder="Find on the map" aria-label="Find on the map" onChange={e => find(e.target.value)} />;
  const marks = counts.map(c => <button type="button" key={c.text} title={c.title} onClick={() => go('#rings .ring', c.text)}><Mark kind={markOf(c.text)} />{c.text.replace(/^(\d+)/, '$1 ')}</button>);
  const view = <><button type="button" onClick={() => go('#valuesBtn')}>Values on the lines</button><button type="button" onClick={() => go('#flowBtn')}>Animate the traffic</button></>;
  const share = <><button type="button" onClick={() => go('#shareBtn')}>Copy a link to this view</button><button type="button" onClick={() => go('[data-export="png"]')}>Picture (PNG)</button><button type="button" onClick={() => go('[data-export="svg"]')}>Picture (SVG)</button></>;
  const crumbs = (
    <nav aria-label="Level">
      <button type="button" onClick={onUp}>All journeys</button><span aria-hidden="true">/</span>
      {journey ? <><button type="button" onClick={onJourney}>{capital(journey)}</button><span aria-hidden="true">/</span></> : null}<b aria-current="page">Map</b>
    </nav>
  );
  return (
    <div className="map-level">
      <header className="map-head" style={BAR}>
        <div>{header === 'proposed' ? LOGO : null}{crumbs}<span className="grow" />
          {header === 'proposed' ? <>
            <span className="on-wide">{search}</span>
            <Menu name={<span>Live<span className="on-wide">, 4 s ago</span></span>}><button type="button" onClick={() => go('#liveBtn')}>Pause or follow live rounds</button><button type="button" onClick={() => go('#historyBtn')}>Open a stored round</button><button type="button" onClick={() => go('#exploreBtn')}>Compare two rounds</button><button type="button" onClick={() => go('[data-tab="sources"]')}>Where the data comes from</button></Menu>
          </> : null}
        </div>
        {header === 'proposed' ? <div>
          <button type="button" className="tool on-phone" aria-expanded={finding} onClick={() => setFinding(!finding)}>Find</button>
          <button type="button" className="tool" onClick={() => go('#filterBtn')}>Filter</button>
          <span className="counts on-wide">{marks}</span>
          <span className="grow" />
          <button type="button" className="tool" onClick={() => go('#stepsBtn')}>Next steps {steps}</button>
          <span className="on-wide"><Menu name="View">{view}</Menu></span>
          <span className="on-wide"><Menu name="Share">{share}</Menu></span>
          <span className="on-phone"><Menu name="More">{marks}{view}{share}</Menu></span>
          {finding ? <span className="on-phone whole">{search}</span> : null}
        </div> : null}
      </header>
      <div className="map-body"><TeiaMap id={`levels-${scene}-${header}`} snapshot={() => data.snapshot} options={{ journey }} act={act} /></div>
    </div>
  );
}
