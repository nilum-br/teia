// Reads the tokens and rules out of teia-ui.js as it is written, for the
// design system pages and for internal/api/design-tokens.test.mjs.
// No imports: the test runs it under node without installing anything.

export type Tokens = Record<string, string>;
export type Rule = { selector: string; body: string };

const OPENINGS = ['const STYLE = `', 'style.textContent = STYLE + `', 'const SVG_CSS = `'];

/** The component's three stylesheets: the page's, the workspace's and the map's. */
export function sheetsOf(source: string): string[] {
  return OPENINGS.map(opening => {
    const start = source.indexOf(opening);
    if (start < 0) throw new Error(`teia-ui.js has no stylesheet at ${opening}`);
    return source.slice(start + opening.length, source.indexOf('`;', start));
  });
}

/** Every rule in a stylesheet; one inside @media comes out with its own selector. */
export const rulesOf = (css: string): Rule[] => [...css.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}]+)\{([^{}]*)\}/g)]
  .map(([, selector, body]) => ({ selector: selector.trim().replace(/\s+/g, ' '), body: body.trim() }));

/** The custom properties a selector sets. */
export function tokensOf(css: string, selector: string): Tokens {
  const rule = rulesOf(css).find(r => r.selector === selector && r.body.includes('--'));
  if (!rule) throw new Error(`teia-ui.js has no tokens at ${selector}`);
  return Object.fromEntries([...rule.body.matchAll(/(--[\w-]+):\s*([^;]+)/g)].map(([, name, value]) => [name, value.trim()]));
}

/** What the map uses on teia's page, on its top bar and inside a Grafana panel, in both themes. */
export function themesOf(source: string) {
  const [css] = sheetsOf(source);
  const dark = tokensOf(css, ':host'), light = tokensOf(css, ':host([data-theme="light"])');
  const bar = tokensOf(css, '.teia.page header'), panel = tokensOf(css, '.teia.panel');
  return {
    dark, light, bar, panelDark: panel, panelLight: { ...panel, ...tokensOf(css, ':host([data-theme="light"]) .teia.panel') },
  };
}

/** Distinct px values of a property, smallest first. The font shorthand counts as a font size. */
export function pxValues(source: string, property: 'font-size' | 'border-radius'): number[] {
  const css = sheetsOf(source).join('\n').replace(/\/\*[\s\S]*?\*\//g, '');
  const found = [...css.matchAll(new RegExp(`${property}:\\s*([^;}]+)`, 'g'))].map(m => m[1]);
  if (property === 'font-size') found.push(...[...css.matchAll(/font:\s*([\d.]+px)/g)].map(m => m[1]));
  else found.push(...[...css.matchAll(/--radius:\s*([^;]+)/g)].map(m => m[1]));
  return [...new Set(found.flatMap(v => [...v.matchAll(/([\d.]+)px/g)].map(m => Number(m[1]))))].sort((a, b) => a - b);
}

type Rgba = [number, number, number, number];
export function parseColor(value: string): Rgba {
  const hex = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(value);
  if (hex) return [parseInt(hex[1], 16), parseInt(hex[2], 16), parseInt(hex[3], 16), 1];
  const rgb = /^rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)(?:[,\s/]+([\d.]+))?\s*\)$/.exec(value);
  if (rgb) return [Number(rgb[1]), Number(rgb[2]), Number(rgb[3]), rgb[4] === undefined ? 1 : Number(rgb[4])];
  throw new Error(`not a hex or rgb() colour: ${value}`);
}

const luminance = (rgb: number[]) => rgb.map(v => v / 255).map(v => v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4)
  .reduce((sum, v, i) => sum + v * [.2126, .7152, .0722][i], 0);

/** WCAG 2.2 contrast of a colour laid over a solid surface. */
export function contrast(value: string, surface: string): number {
  const [r, g, b, a] = parseColor(value), under = parseColor(surface);
  const over = [r, g, b].map((v, i) => v * a + under[i] * (1 - a));
  const [hi, lo] = [luminance(over), luminance(under.slice(0, 3))].sort((x, y) => y - x);
  return (hi + .05) / (lo + .05);
}
