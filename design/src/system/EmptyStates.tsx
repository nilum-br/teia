import { empty, healthy } from '../fixtures/shop';
import { Part, Parts } from '../teia/Parts';
import { type Act, control, press } from '../teia/TeiaMap';
import { Page, Section } from './Page';

const noFindings = () => ({ ...healthy(), findings: [], changes: [] });
const nothingMatches: Act = async root => {
  const search = await control<HTMLInputElement>(root, '#search');
  search.value = 'team:nobody';
  search.dispatchEvent(new Event('input', { bubbles: true }));
  await press(root, '#isolateBtn');
};

export function EmptyStates() {
  return (
    <Page title="Empty states" lead="An empty state says what will appear and what to do. It never says that all is well: no data is not good news.">
      <Parts id="design-empty" snapshot={empty}>{root => (
        <Section title="Nothing to draw yet"><div className="parts">
          <Part root={root} selector="#empty" name="No call discovered">The empty map teaches the marks it is about to use, and leads to the sources.</Part>
          <Part root={root} selector="#pane-sources .src" all name="Why it is empty">A source that failed says so in the server’s words, with what to check.</Part>
          <Part root={root} selector="#pane-details > p" name="Nothing selected">Says what to click.</Part>
        </div></Section>
      )}</Parts>
      <Parts id="design-empty-filter" snapshot={() => healthy()} act={nothingMatches}>{root => (
        <Section title="Nothing in this view"><div className="parts"><Part root={root} selector="#empty" name="Filters match nothing">One way out, and it undoes only the filters.</Part></div></Section>
      )}</Parts>
      <Parts id="design-empty-steps" snapshot={noFindings}>{root => (
        <Section title="Nothing to say"><div className="parts">
          <Part root={root} selector="#pane-steps > p" name="No findings">Says that missing telemetry may still hide problems.</Part>
          <Part root={root} selector="#pane-activity > p" name="No changes">Says when something will show here.</Part>
        </div></Section>
      )}</Parts>
    </Page>
  );
}
