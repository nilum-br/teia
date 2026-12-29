// design/DESIGN.md writes the component's tokens down for the design gallery.
// This fails when teia-ui.js and that file say different things.
//
//   node --test internal/api/design-tokens.test.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import { pxValues, rulesOf, sheetsOf, themesOf } from '../../design/src/teia/stylesheet.ts';

const source = readFileSync(new URL('./ui/teia-ui.js', import.meta.url), 'utf8');
const [, front, body] = readFileSync(new URL('../../design/DESIGN.md', import.meta.url), 'utf8').replaceAll('\r\n', '\n').split(/^---$/m);

const written = Object.fromEntries([...front.matchAll(/^ {2}([\w-]+): \{ light: "([^"]+)", dark: "([^"]+)" \}$/gm)].map(([, name, light, dark]) => [name, { light, dark }]));
const themes = themesOf(source);
// Not colours: the shadow and the radius have rules of their own, and the grid is off.
const NOT_COLOURS = new Set(['--shadow', '--radius', '--grid']);
const pairs = (prefix, light, dark) => Object.keys(dark).filter(k => !NOT_COLOURS.has(k)).map(k => [prefix + k.slice(2), { light: light[k], dark: dark[k] }]);
const numbers = text => text.split(',').map(Number);

describe('design tokens (design/DESIGN.md)', () => {
  it('has every colour of the page, the bar and the Grafana panel, with its value', () => {
    assert.deepEqual(written, Object.fromEntries([
      ...pairs('', themes.light, themes.dark), ...pairs('bar-', themes.bar, themes.bar), ...pairs('grafana-', themes.panelLight, themes.panelDark),
    ]));
  });

  it('has every font size and corner', () => {
    assert.deepEqual(numbers(/^Sizes in px: (.+)$/m.exec(body)[1]), pxValues(source, 'font-size'));
    // Boxes inside icons have corners of 1; the stylesheets do not.
    assert.deepEqual(numbers(/^rounded: \[(.+)\]$/m.exec(front)[1]), [1, ...pxValues(source, 'border-radius')]);
  });

  it('has the height of each control', () => {
    const rules = sheetsOf(source).flatMap(rulesOf);
    const measures = [...body.matchAll(/^\| [^|]+ \| (\d+px) \| `([^`]+)` \|$/gm)];
    assert.equal(measures.length, 4);
    for (const [, height, selector] of measures) {
      assert.ok(rules.some(r => r.selector === selector && new RegExp(`(?:^|[;\\s])height: ${height}`).test(r.body)), `${selector} is ${height} high`);
    }
  });

  it('has the size of a card, the hatch and the dash', () => {
    assert.match(source, /NODE_W = 196, NODE_H = 62\b/);
    assert.match(source, /id: 'teia-blind', width: '7', height: '7', patternUnits: 'userSpaceOnUse', patternTransform: 'rotate\(45\)'/);
    assert.match(source, /\.edge\.s-stale path\.line \{ stroke-dasharray: 5 4;/);
  });
});
