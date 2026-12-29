import { pxValues, rulesOf } from '../teia/stylesheet';
import { sheets, source } from '../teia/tokens';
import { Page, Section } from './Page';

const SAMPLE: Record<string, string> = {
  17: 'orders-db', 16: 'Share this view', 15: 'teia', 14: 'checkout', 13.5: 'inventory calls orders-db but it is not declared', 13: 'From prometheus (traces), the 2 min to 21:27:39.',
  12.5: '97 of 100 connections in use', 12: 'declared and seen', 11.5: 'OTEL_SERVICE_NAME=payments', 11: 'PostgreSQL · 49.3/s', 10.5: '24.6/s · p95 121 ms', 10: '3',
};
const RULES = sheets.flatMap(rulesOf);
const usedBy = (size: number) => [...new Set(RULES.filter(r => new RegExp(`(?:font-size:\\s*|font:\\s*)${String(size).replace('.', '\\.')}px`).test(r.body)).map(r => r.selector.split(',')[0]))];

export function Type() {
  const sizes = pxValues(source, 'font-size').toReversed();
  return (
    <Page title="Type" lead="One family, IBM Plex Sans, which the component carries with it. Inside Grafana it takes Grafana’s font. Numbers are always tabular, so a value that changes does not move its neighbours.">
      <Section title="Sizes" about="Read from the stylesheet: this list is what the component uses today. The steps are small because the map is dense; weight and ink separate levels before size does.">
        {sizes.map(size => (
          <div className="type-row" key={size}>
            <code>{size} px</code>
            <span style={{ fontSize: size, fontWeight: size >= 13.5 ? 600 : 400 }}>{SAMPLE[size] ?? 'teia'}</span>
            <small>{usedBy(size).slice(0, 5).join('   ')}{usedBy(size).length > 5 ? ` and ${usedBy(size).length - 5} more` : ''}</small>
          </div>
        ))}
      </Section>
      <Section title="Weights">
        {[[400, 'Sentences: teia only knows about it through what others report.'], [500, 'Controls: Next steps, Export, Investigate'], [600, 'Names and titles: orders-db']].map(([weight, text]) => (
          <div className="type-row" key={weight}><code>{weight}</code><span style={{ fontWeight: weight }}>{text}</span></div>
        ))}
      </Section>
      <Section title="Shape" about="Corners are small and strokes are thin, so the marks that mean something stand out.">
        <div className="type-row"><code>radius</code><span>{pxValues(source, 'border-radius').join(', ')} px. Cards and controls take 6, floating surfaces 8, boxes inside icons 1.</span></div>
        <div className="type-row"><code>stroke</code><span>1 px borders, 1.5 px for a failing or selected card, 1.5 px on a 20 px grid for icons.</span></div>
        <div className="type-row"><code>card</code><span>196 × 62 px, one card every 300 px across and 112 px down.</span></div>
        <div className="type-row"><code>control</code><span>30 px high on the page, 28 px in a panel, 26 px for chips and the plan line.</span></div>
      </Section>
    </Page>
  );
}
