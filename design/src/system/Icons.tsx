import TeiaUI from 'teia-ui';
import { Page, Section } from './Page';

const { CATEGORY, REASON, TECH } = TeiaUI.core;
const GENERIC = new Set(['Microservice', 'External', 'Frontend', 'Job', 'Function']);
const LINES = Array.from({ length: 21 }, (_, i) => `M${i} 0V20M0 ${i}H20`).join('');

/** The drawing comes from the component's own source, never from input. */
function Drawing({ icon, size, grid = false }: { icon: string; size?: number; grid?: boolean }) {
  return (
    <svg viewBox="0 0 20 20" width={size} height={size} className={grid ? 'on-grid' : undefined} aria-hidden="true">
      {grid ? <><path className="grid" d={LINES} /><rect className="pad" x="1" y="1" width="18" height="18" /></> : null}
      <g fill="none" stroke="currentColor" strokeWidth={size && size < 16 ? 1.75 : 1.5} strokeLinecap="square" strokeLinejoin="miter" dangerouslySetInnerHTML={{ __html: icon }} />
    </svg>
  );
}

function Library({ items, about }: { items: Record<string, { label: string; icon: string }>; about: (id: string) => string }) {
  return (
    <ul className="icons">{Object.entries(items).map(([id, { label, icon }]) => (
      <li key={id}><Drawing icon={icon} grid /><h3>{label}</h3><div><span className="sizes"><Drawing icon={icon} size={20} /><Drawing icon={icon} size={14} /></span><small>{about(id)}</small></div></li>
    ))}</ul>
  );
}

const technologies = (id: string) => Object.values(TECH).filter(t => t.cat === id && !GENERIC.has(t.label)).map(t => t.label).slice(0, 3).join(', ');

export function Icons({ library }: { library: 'components' | 'reasons' }) {
  return library === 'components' ? (
    <Page title="Icons: what a component is" lead="One pictogram per kind of component, drawn for teia on a 20 px grid with 1 px of padding, a 1.5 px stroke with square ends, and no fill. A filled dot is always a unit of work: a request, a message, a record.">
      <Section title={`${Object.keys(CATEGORY).length} kinds`} about="Each is shown on its grid, at 20 px and at 14 px, the smallest size it has to survive."><Library items={CATEGORY} about={technologies} /></Section>
    </Page>
  ) : (
    <Page title="Icons: why it is amber or red" lead="The tag on a card or a line starts with one of these. The number that crossed the rule comes after it.">
      <Section title={`${Object.keys(REASON).length} reasons`}><Library items={REASON} about={() => ''} /></Section>
    </Page>
  );
}
