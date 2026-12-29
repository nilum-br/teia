import { contrast } from '../teia/stylesheet';
import { grafanaTokens, themes } from '../teia/tokens';
import { Page, Section } from './Page';

type Row = { token: string; use: string; on: string; least?: number };
const SURFACES: Row[] = [
  { token: '--bg', use: 'Under the map', on: '--bg' }, { token: '--bg-2', use: 'Filter bar', on: '--bg' }, { token: '--panel', use: 'Details, menus, legend', on: '--bg' },
  { token: '--panel-2', use: 'Hover, quiet blocks', on: '--panel' }, { token: '--card', use: 'A component’s card', on: '--bg' }, { token: '--card-hi', use: 'The card under the pointer or selected', on: '--card' }, { token: '--field', use: 'Inputs and snippets', on: '--panel' },
  { token: '--line', use: 'Dividers', on: '--panel' }, { token: '--line-2', use: 'Borders of controls and cards', on: '--card' },
];
const INK: Row[] = [
  { token: '--ink', use: 'Names, values, titles', on: '--panel', least: 4.5 }, { token: '--ink-2', use: 'Sentences', on: '--panel', least: 4.5 }, { token: '--muted', use: 'Units, captions, where a value is from', on: '--panel', least: 4.5 },
  { token: '--accent', use: 'Selection, focus and links', on: '--panel', least: 4.5 },
];
const HEALTH: Row[] = [
  { token: '--healthy', use: 'Icon of a healthy component', on: '--card', least: 3 }, { token: '--degraded', use: 'Icon, outline and triangle when degraded', on: '--card', least: 3 }, { token: '--failing', use: 'Icon, outline and cross when failing', on: '--card', least: 3 }, { token: '--unknown', use: 'Health nobody measured', on: '--card', least: 3 },
  { token: '--ok-text', use: 'Words about health, healthy', on: '--panel', least: 4.5 }, { token: '--warn-text', use: 'Words about health, degraded', on: '--panel', least: 4.5 }, { token: '--err-text', use: 'Words about health, failing', on: '--panel', least: 4.5 },
];
const MARKS: Row[] = [
  { token: '--hatch', use: 'The hatch of a blind spot', on: '--card', least: 3 }, { token: '--stale', use: 'Dashed: declared, not seen', on: '--bg', least: 3 }, { token: '--edge', use: 'A line whose health is unknown', on: '--bg', least: 3 }, { token: '--particle', use: 'A unit of work on the move', on: '--bg', least: 3 },
];

type Side = { name: string; tokens: Record<string, string> };
const PAGE: Side[] = [{ name: 'Light', tokens: themes.light }, { name: 'Dark', tokens: themes.dark }];
const GRAFANA: Side[] = [{ name: 'Grafana light', tokens: grafanaTokens('light') }, { name: 'Grafana dark', tokens: grafanaTokens('dark') }];
const BAR: Side[] = [{ name: 'Both themes', tokens: { ...themes.dark, ...themes.bar } }];

function Swatch({ tokens, row }: { tokens: Record<string, string>; row: Row }) {
  const value = tokens[row.token], surface = tokens[row.on], own = row.token === row.on;
  const ratio = own ? 0 : contrast(value, surface);
  return (
    <span className="swatch">
      <i style={{ background: own ? value : surface }}>{own ? null : <b style={{ background: value }} />}</i>
      <span><code>{value}</code><small>{own ? 'the ground' : `${ratio.toFixed(1)}:1 on ${row.on.slice(2)}${row.least && ratio < row.least ? `, under ${row.least}:1` : ''}`}</small></span>
    </span>
  );
}

function Tokens({ rows, sides }: { rows: Row[]; sides: Side[] }) {
  return (
    <div className="scroll-x">
      <table className="tokens">
        <thead><tr><th scope="col">Token</th><th scope="col">What it is for</th>{sides.map(s => <th scope="col" key={s.name}>{s.name}</th>)}</tr></thead>
        <tbody>{rows.map(row => (
          <tr key={row.token}><td><code>{row.token.slice(2)}</code></td><td className="use">{row.use}</td>{sides.map(s => <td key={s.name}><Swatch tokens={s.tokens} row={row} /></td>)}</tr>
        ))}</tbody>
      </table>
    </div>
  );
}

export function Colour({ surface }: { surface: 'page' | 'grafana' | 'bar' }) {
  if (surface === 'bar') return (
    <Page title="Colour: the top bar" lead="The bar on teia’s own page is Nilum navy in both themes, and it is the only place the brand shows. Lime marks what is on or focused there, and nothing else.">
      <Tokens sides={BAR} rows={[{ token: '--bg-2', use: 'Nilum navy', on: '--bg-2' }, { token: '--accent', use: 'Nilum lime: on, or focused', on: '--bg-2', least: 3 }, ...INK.slice(0, 3).map(r => ({ ...r, on: '--bg-2' })), ...HEALTH.slice(0, 4).map(r => ({ ...r, on: '--bg-2' }))]} />
    </Page>
  );
  const sides = surface === 'grafana' ? GRAFANA : PAGE;
  return (
    <Page title={surface === 'grafana' ? 'Colour: inside Grafana' : 'Colour: teia’s page'} lead={surface === 'grafana'
      ? 'A panel takes Grafana’s surfaces, so nothing reads as a box in a box. Ink, health and the marks are the page’s own.'
      : 'Green, amber and red say health and nothing else. Blue says what is selected or focused. Everything else is told by a stroke or a shape, so the map still reads without colour.'}>
      <Section title="Health" about="Never alone: amber comes with a triangle, red with a cross, and a tag says why."><Tokens rows={HEALTH} sides={sides} /></Section>
      <Section title="The marks that carry the grammar" about="At least 3:1 on the surface under them, in every theme."><Tokens rows={MARKS} sides={sides} /></Section>
      <Section title="Ink and focus"><Tokens rows={INK} sides={sides} /></Section>
      <Section title="Surfaces and lines"><Tokens rows={SURFACES} sides={sides} /></Section>
    </Page>
  );
}
