import { CARD_PLACES, cards, CHOICE_PLACES, choice, LINE_PLACES, lines } from '../fixtures/specimens';
import { Specimen } from '../teia/Specimen';
import { Page, Section } from './Page';

const Captions = ({ of }: { of: [string, string][] }) => <dl className="captions">{of.map(([name, text]) => <div key={name}><dt>{name}</dt><dd>{text}</dd></div>)}</dl>;

export function Grammar({ show }: { show: 'lines' | 'cards' }) {
  return show === 'lines' ? (
    <Page title="Map grammar: lines" lead="A line says whether two people agree: the one who wrote the flows file, and the traffic. This is the real map with its controls hidden; point at a line or select it.">
      <Section title="Intent and traffic, then health">
        <Specimen id="design-lines" snapshot={lines} places={LINE_PLACES} />
        <Captions of={[
          ['Solid', 'Declared in a flows file and seen in traffic.'], ['Solid with a +', 'Seen, and declared nowhere. News, not a warning, so it takes no colour.'], ['Dashed', 'Declared, and silent while teia could see the caller.'],
          ['Amber, with a tag', 'Degraded. The tag carries the number that crossed the rule.'], ['Red, with a tag', 'Failing. The line keeps its + or its dashes: health never hides intent.'],
        ]} />
      </Section>
    </Page>
  ) : (
    <Page title="Map grammar: cards" lead="A card says how teia knows a component. The outline and the hatch are about sight; the icon’s colour, the triangle and the cross are about health. The two never trade places.">
      <Section title="Every state of a card">
        <Specimen id="design-cards" snapshot={cards} places={CARD_PLACES} />
        <Captions of={[
          ['Solid card', 'Seen first-hand: its own SDK, sidecar, eBPF probe or database explorer reports it.'], ['Hatched card', 'A blind spot. Only its callers report it, so whatever it calls is invisible.'], ['Dashed card', 'Known from an inventory or a flows file, with no traffic seen.'],
          ['Grey icon', 'Health nobody measured. It is never drawn as healthy.'], ['Hatched and red', 'Both are true: it fails, and teia sees that only from outside.'],
        ]} />
      </Section>
      <Section title="Selected" about="Blue is the outline of what is selected, focused or under the pointer. What it talks to stays; everything else steps back.">
        <Specimen id="design-choice" snapshot={choice} places={CHOICE_PLACES} select="selected" />
      </Section>
    </Page>
  );
}
