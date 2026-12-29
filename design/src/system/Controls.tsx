import { failing, healthy } from '../fixtures/shop';
import { Part, Parts } from '../teia/Parts';
import { type Act, press } from '../teia/TeiaMap';
import { Page, Section } from './Page';

const withChoices: Act = async root => {
  await press(root, '.jtab', 'checkout');
  await press(root, '.ring', 'seen, not declared');
};
const onDatabase: Act = async (root, ui) => { ui.focus('orders-db'); await press(root, '.tab', 'Details'); };

export function Controls() {
  return (
    <Page title="Controls" lead="Each sample is a copy of the element in the running component, under its own stylesheet. Nothing here is redrawn, so nothing here can fall behind.">
      <Parts id="design-controls" snapshot={() => healthy()}>{root => (
        <Section title="On the top bar">
          <div className="parts">
            <Part root={root} surface="bar" selector=".ring" all name="The plan line">The map’s marks with their counts, read like a diff. Each one is a button that shows only those.</Part>
            <Part root={root} surface="bar" selector="#seamBtn" name="Buttons">An outline, 30 px high. What is on gets the lime tint. There is no filled button: nothing here is the one thing to do.</Part>
            <Part root={root} surface="bar" selector=".search" name="Search">Finds by name, or by <code>key:value</code>.</Part>
            <Part root={root} surface="bar" selector=".live" name="Live">Green only while rounds arrive, amber when a source is down, and always the age of what is drawn. It opens what belongs to time: pause, history, sources.</Part>
            <Part root={root} selector=".toolbar .ctl" name="The tools">What acts on the view. A menu says in one word what is in it.</Part>
            <Part root={root} selector="#viewList" name="A menu">Each control with its shortcut. A switch leaves the menu open, an action closes it.</Part>
          </div>
        </Section>
      )}</Parts>
      <Parts id="design-choices" snapshot={() => healthy()} act={withChoices}>{root => (
        <Section title="When something is chosen">
          <div className="parts">
            <Part root={root} surface="bar" selector=".ring[aria-pressed='true']" name="A pressed count">The map shows only these.</Part>
            <Part root={root} selector=".fchip" all name="Filters in use">What the map is narrowed to, each with its way out.</Part>
            <Part root={root} selector=".headline" name="What the view holds">How many components, and the worst thing among them.</Part>
          </div>
        </Section>
      )}</Parts>
      <Parts id="design-details" snapshot={() => failing()} act={onDatabase}>{root => (
        <Section title="In the details">
          <div className="parts">
            <Part root={root} selector="#pane-details .hero" name="The component">Name first, then health, kind and how teia sees it, in words.</Part>
            <Part root={root} selector="#pane-details .evidence-card" name="Why it is red">What was measured, against which limit, and where it was read.</Part>
            <Part root={root} selector="#pane-details .kv" name="Values with their origin">Every value has one line under it: which source, and which minutes.</Part>
            <Part root={root} selector="#pane-details .labels" name="Tags">Small, square and quiet. They are data, so they take no colour.</Part>
            <Part root={root} selector="#pane-steps .card-f.warning" name="A finding, warning">What teia cannot see or cannot match, why, and the narrowest thing that fixes it.</Part>
            <Part root={root} selector="#pane-steps .card-f.info" name="A finding, info">The square is the severity. Blue is information, not health.</Part>
          </div>
        </Section>
      )}</Parts>
      <Parts id="design-panel-controls" mode="panel" snapshot={() => failing()}>{root => (
        <Section title="In a Grafana panel" about="Two pixels shorter, on Grafana’s surface and in Grafana’s font.">
          <div className="parts"><Part root={root} surface="panel" selector=".toolbar .ctl" name="Buttons">The same outline, with the accent in blue: the navy bar stays on teia’s own page.</Part></div>
        </Section>
      )}</Parts>
    </Page>
  );
}
