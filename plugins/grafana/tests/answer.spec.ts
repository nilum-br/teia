import { type Page, expect, test } from '@playwright/test';
import { resolve } from 'node:path';
import type { TeiaSnapshot } from '../src/teia/teia-ui';

// teia's answer page: which journeys work, in words. Served under a path
// prefix here, as an Ingress may, with its API answered from fixtures.
const at = '2026-10-15T12:00:00Z', prefix = '/apps/teia/';
type Node = TeiaSnapshot['nodes'][number];
type Edge = TeiaSnapshot['edges'][number];
const node = (id: string, journey: string, extra: Partial<Node> = {}): Node => ({ id, kind: 'service', health: 'healthy', visibility: 'full', sources: ['metrics'], ...extra, labels: { ...(journey && { journey }), team: 'shop', ...extra.labels } });
const edge = (from: string, to: string, extra: Partial<Edge> = {}): Edge => ({ from, to, state: 'ok', declared: true, observed: true, health: 'healthy', requestRate: 10, signals: ['metrics'], sources: ['metrics'], ...extra });
const snapshot = (nodes: Node[], edges: Edge[] = [], extra: Partial<TeiaSnapshot> = {}): TeiaSnapshot => ({ round: 1, generatedAt: at, timeMode: 'current', findings: [], sources: [], nodes, edges, coverage: { visibility: 1, declared: 1, observed: 1 }, ...extra });
const full = [{ cause: 'saturation' as const, health: 'failing' as const, what: 'connections used', value: .97, limit: .9, unit: 'share', summary: '97% connections used' }];

const well = () => snapshot([node('web', 'browse'), node('orders', 'checkout'), node('db', '', { kind: 'database' })], [edge('web', 'orders'), edge('orders', 'db')]);
const failing = () => {
  const s = well();
  s.nodes[2] = node('db', '', { kind: 'database', health: 'failing', reasons: full, labels: { team: 'data' } });
  s.edges = [edge('web', 'orders', { errorRate: .18 }), edge('orders', 'db', { health: 'failing', reason: 'save the order' })];
  return s;
};
const unseen = () => { const s = well(); for (const n of s.nodes.slice(1)) { n.visibility = 'partial'; } return s; };
const many = (journeys = 40, parts = 300) => {
  const nodes = Array.from({ length: parts }, (_, i) => node(`part-${i}`, `journey-${i % journeys}`, i === 0 ? { health: 'failing', errorRate: .1, reasons: full } : i === 1 ? { visibility: 'partial' } : {}));
  return snapshot(nodes, nodes.slice(journeys).map((n, i) => edge(nodes[i].id, n.id)));
};

type Answers = { snapshot?: TeiaSnapshot | { status: number; body: unknown }; history?: { enabled: boolean; before?: TeiaSnapshot }; clusters?: string[] };
type StreamWindow = Window & { push(data: unknown): void; drop(): void };

async function open(page: Page, answers: Answers = {}, query = '') {
  const errors: string[] = [], asked: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.addInitScript(() => {
    const streams: FakeStream[] = [];
    class FakeStream extends EventTarget {
      static readonly CLOSED = 2;
      readyState = 1;
      onopen?: () => void;
      onerror?: () => void;
      constructor() { super(); streams.push(this); setTimeout(() => this.onopen?.()); }
      close() { this.readyState = 2; }
    }
    const w = window as unknown as StreamWindow & { EventSource: unknown };
    w.EventSource = FakeStream;
    w.push = data => streams.at(-1)!.dispatchEvent(new MessageEvent('snapshot', { data: JSON.stringify(data) }));
    w.drop = () => { streams.at(-1)!.readyState = 0; streams.at(-1)!.onerror?.(); };
  });
  // Every request is answered here, so no server is needed. Browsers allow the
  // clipboard only over HTTPS or on localhost, never on http://teia:8080.
  const base = 'http://localhost:8480';
  await page.route(`**${prefix}**`, route => {
    const url = new URL(route.request().url()), path = url.pathname.slice(prefix.length);
    if (!path.startsWith('api/v1/')) return route.fulfill({ path: resolve('../../internal/api/ui', path || 'index.html') });
    asked.push(path + url.search);
    const name = path.slice('api/v1/'.length), history = answers.history ?? { enabled: false };
    if (name === 'snapshot') {
      const s = answers.snapshot ?? well();
      return 'status' in s ? route.fulfill({ status: s.status, json: s.body }) : route.fulfill({ json: url.searchParams.has('cluster') ? { ...s, cluster: url.searchParams.get('cluster') } : s });
    }
    if (name === 'clusters') return route.fulfill({ json: { clusters: (answers.clusters ?? ['']).map(c => ({ name: c })) } });
    if (name === 'changes') return route.fulfill({ json: [{ at, type: 'node.health', subject: 'db', from: 'healthy', to: 'failing', message: '' }] });
    if (name === 'history') {
      const from = history.before?.generatedAt, inside = from && from >= url.searchParams.get('from')! && from <= url.searchParams.get('to')!;
      return route.fulfill({ json: { enabled: history.enabled, availablePeriod: from && { from, to: from }, snapshots: inside ? [{ id: 'then', generatedAt: from }] : [] } });
    }
    return name === 'history/then' ? route.fulfill({ json: history.before }) : route.fulfill({ status: 404, json: { error: 'not found' } });
  });
  await page.clock.setFixedTime(new Date(Date.parse(at) + 5000));
  await page.goto(`${base}${prefix}answer.html${query}`);
  return { errors, asked };
}
const title = (page: Page) => page.getByRole('heading', { level: 1 });
const row = (page: Page, name: string) => page.locator('.rows > li', { has: page.getByRole('link', { name, exact: true }) });
const push = (page: Page, data: TeiaSnapshot) => page.evaluate(s => (window as unknown as StreamWindow).push(s), data);

test('all well', async ({ page }) => {
  const { errors } = await open(page);
  await expect(title(page)).toHaveText('Both journeys are working.');
  await expect(page.locator('.sight')).toContainText('teia sees all 3 parts first-hand.');
  await expect(row(page, 'Checkout')).toContainText('Working');
  await expect(page.locator('.status')).toHaveText('Updated 5 s ago');
  await expect(page.getByText('teia has no data for it')).toContainText('customers affected, revenue, service targets and deploys');
  expect(errors).toEqual([]);
});

test('one journey failing leads to its page, then to the map with the part selected, and back', async ({ page }) => {
  await open(page, { snapshot: failing() });
  await expect(title(page)).toHaveText('Checkout is failing.');
  await expect(row(page, 'Checkout')).toContainText('18% of the calls coming in fail.');
  await expect(row(page, 'Checkout')).toContainText('db: 97% of connections in use. The call to “save the order” is failing.');
  await expect(row(page, 'Checkout')).toContainText('Team data. For 1 min.');
  await expect(row(page, 'Browse')).toContainText('Working');
  await expect(page.locator('main')).not.toContainText(/\bcause/i);
  await page.getByRole('link', { name: 'Checkout', exact: true }).click();
  await expect(page).toHaveURL(/\/apps\/teia\/answer\.html\?journey=checkout$/);
  await expect(title(page)).toHaveText('Checkout is failing.');
  await page.getByRole('link', { name: 'Open the map at db' }).click();
  await expect(page).toHaveURL(/\/apps\/teia\/\?journey=checkout&select=db$/);
  await expect(page.locator('#pane-details h2').first()).toContainText('db');
  await page.getByRole('link', { name: 'This journey in words' }).click();
  await expect(page).toHaveURL(/answer\.html\?journey=checkout$/);
  await page.getByRole('link', { name: 'All journeys' }).click();
  await expect(page).toHaveURL(/answer\.html$/);
  await page.getByRole('link', { name: 'Whole map' }).click();
  await expect(page).toHaveURL(/\/apps\/teia\/$/);
});

test('mostly out of sight never reads as good news', async ({ page }) => {
  await open(page, { snapshot: unseen() });
  await expect(title(page)).toHaveText('No problem in sight, which proves little.');
  await expect(row(page, 'Checkout')).toContainText('Cannot tell');
  await expect(row(page, 'Checkout')).not.toContainText(/healthy|working/i);
});

test('without journeys it says so, and groups by a label that exists', async ({ page }) => {
  await open(page, { snapshot: snapshot([node('web', ''), node('orders', ''), node('db', '', { kind: 'database' })], [edge('web', 'orders'), edge('orders', 'db')]) });
  await expect(title(page)).toHaveText('teia sees your calls, not yet your journeys.');
  await expect(row(page, 'Through web')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Name your first journey' })).toBeVisible();
  const group = page.getByRole('button', { name: 'By team' });
  await group.click();
  await expect(page.getByRole('heading', { name: 'By team, a stand-in for journeys' })).toBeVisible();
  await expect(group).toBeFocused();
  await expect(page).toHaveURL(/\?by=team$/);
  await expect(page.getByRole('link', { name: 'Shop', exact: true })).toHaveAttribute('href', /journey=shop/);
  await expect(page.getByRole('link', { name: 'Shop', exact: true })).toHaveAttribute('href', /by=team/);
});

test('by team and back: a click shows at once, and teams never pass for journeys', async ({ page }) => {
  await open(page, { snapshot: failing() });
  const pressed = () => page.evaluate(() => {
    const root = document.querySelector('#teia')!.shadowRoot!;
    const team = [...root.querySelectorAll<HTMLButtonElement>('.choices button')].find(b => b.textContent === 'By team')!;
    team.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, composed: true }));
    team.click();
    return root.querySelector('[aria-pressed="true"]')!.textContent;
  });
  await expect(page.getByRole('button', { name: 'By team' })).toBeVisible(); // drawn: pressed does not wait
  expect(await pressed()).toBe('By team');
  await page.getByRole('link', { name: 'Shop', exact: true }).click();
  await expect(title(page)).toHaveText('Shop is failing.');
  await page.getByRole('link', { name: 'Open the map at db' }).click();
  await expect(page).toHaveURL(/journeyKey=team/);
  await page.getByRole('link', { name: 'This journey in words' }).click();
  await expect(title(page)).toHaveText('Shop is failing.');
  await page.getByRole('link', { name: 'All journeys' }).click();
  await expect(page.getByRole('heading', { name: 'What each team runs and depends on' })).toBeVisible();
  await page.getByRole('button', { name: 'By journey' }).click();
  await expect(page.getByRole('link', { name: 'Checkout', exact: true })).toBeVisible();
});

test('40 journeys and 300 parts: trouble first, a search, and quick to redraw', async ({ page }) => {
  await open(page, { snapshot: many() });
  await expect(title(page)).toHaveText('Journey-0 is failing.');
  await expect(page.locator('.rows > li')).toHaveCount(2);
  await expect(page.getByRole('heading', { name: 'Working, seen end to end: 38' })).toBeVisible();
  await page.keyboard.press('/');
  const find = page.getByRole('searchbox', { name: 'Find a journey, a team or a part' });
  await expect(find).toBeFocused();
  await find.fill('part-77');
  await expect(page.locator('.rows > li, .small > li')).toHaveCount(1);
  // A new round keeps what was typed.
  const next = many();
  next.nodes[2].health = 'degraded';
  await push(page, next);
  await expect(page.locator('.rest')).toContainText('degraded');
  await expect(find).toHaveValue('part-77');
  await expect(find).toBeFocused();
  await find.fill('nothing like it');
  await expect(page.getByText('No journey, team or part has “nothing like it” in its name.')).toBeVisible();
  await find.fill('');
  const ms = await page.evaluate(s => { const start = performance.now(); (window as unknown as StreamWindow).push(s); return performance.now() - start; }, many());
  test.info().annotations.push({ type: 'redraw', description: `${Math.round(ms)} ms` });
  expect(ms).toBeLessThan(1000); // a guard against a runaway, not a benchmark
});

test('a new round updates the page and keeps the focus; a lost connection is said', async ({ page }) => {
  await open(page);
  const link = page.getByRole('link', { name: 'Checkout', exact: true });
  await link.focus();
  await push(page, failing());
  await expect(title(page)).toHaveText('Checkout is failing.');
  await expect(link).toBeFocused();
  await expect(page.locator('.only-heard[role="status"]')).toHaveText('Checkout is failing.');
  await page.evaluate(() => (window as unknown as StreamWindow).drop());
  await expect(page.locator('.status')).toHaveText(/^Not connected\. This is from .+, 5 s ago\.$/);
});

test('says what changed only when a round is stored', async ({ page }) => {
  await open(page, { history: { enabled: false } });
  await expect(page.getByText('so this page cannot say what changed')).toContainText('history.directory');
  await expect(page.getByText('Nothing differs')).toHaveCount(0);

  const before = { ...failing(), generatedAt: '2026-10-08T12:01:00Z' };
  await page.unrouteAll();
  await open(page, { history: { enabled: true, before } });
  await expect(page.getByRole('heading', { name: 'Since last week' })).toBeVisible();
  await expect(page.locator('.lines')).toHaveText('Checkout went from “failing” to “working”.');

  await page.unrouteAll();
  await open(page, { history: { enabled: true, before: { ...before, generatedAt: '2026-10-15T09:00:00Z' } } });
  await expect(page.getByRole('heading', { name: /^Since 15 October/ })).toBeVisible();
});

test('without an answer from teia it says why, not that all is well', async ({ page }) => {
  await open(page, { snapshot: { status: 401, body: { error: 'missing or invalid token' } } });
  await expect(title(page)).toHaveText('teia did not answer.');
  await expect(page.locator('.rest')).toHaveText('Missing or invalid token.');
  await expect(page.locator('main')).toBeHidden();
  await page.unrouteAll();
  await open(page, { snapshot: snapshot([], [], { generatedAt: '0001-01-01T00:00:00Z' }) });
  await expect(title(page)).toHaveText('teia is still reading its sources.');
});

test('names from telemetry stay text', async ({ page }) => {
  const evil = '<img src=x onerror="window.owned=1">';
  const s = snapshot([node(evil, evil, { health: 'failing', reasons: full, labels: { team: evil } })], [], { sources: [{ name: evil, type: 'x', state: 'error' }] as TeiaSnapshot['sources'] });
  const { errors } = await open(page, { snapshot: s, clusters: [evil, 'b'] }, `?by=${encodeURIComponent(evil)}`);
  await expect(title(page)).toContainText('<img src=x');
  await expect(page.locator('img')).toHaveCount(0);
  expect(await page.evaluate(() => 'owned' in window)).toBe(false);
  expect(errors).toEqual([]);
});

test('copies the answer, or offers it when the browser keeps the clipboard', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await open(page, { snapshot: failing() });
  await page.getByRole('button', { name: 'Copy as text' }).click();
  await expect(page.getByRole('button', { name: 'Copied' })).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toContain('- Checkout: failing. 18% of the calls coming in fail. db: 97% of connections in use. Team: data.');
  await page.evaluate(() => { Object.defineProperty(navigator, 'clipboard', { value: undefined }); });
  await page.getByRole('button', { name: 'Copied' }).click();
  const text = page.getByRole('textbox', { name: 'The answer as text' });
  await expect(text).toBeFocused();
  await expect(text).toHaveValue(/^Checkout is failing\./);
});

test('several clusters: says which one, and asks only for that one', async ({ page }) => {
  const { asked } = await open(page, { clusters: ['north', 'south'] }, '?cluster=south');
  const pick = page.getByRole('combobox', { name: 'Cluster' });
  await expect(pick).toHaveValue('south');
  await expect(page.getByRole('link', { name: 'Checkout', exact: true })).toHaveAttribute('href', /cluster=south/);
  await pick.selectOption('north');
  await expect(page).toHaveURL(/cluster=north/);
  await expect(page.getByRole('link', { name: 'Whole map' })).toHaveAttribute('href', /cluster=north/);
  await expect(title(page)).toHaveText('Both journeys are working.');
  expect(asked.filter(a => a.startsWith('api/v1/snapshot'))).toEqual(['api/v1/snapshot?cluster=south', 'api/v1/snapshot?cluster=north']);
});

for (const width of [390, 320]) {
  test(`fits ${width} px, with names of any length`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    const long = 'a-service-with-a-name-nobody-should-have-given-it'.repeat(2), s = failing();
    s.nodes.push(node(long, long, { health: 'failing', reasons: full, labels: { team: long } }));
    s.nodes.push(...Array.from({ length: 60 }, (_, i) => node(`wide-${i}`, 'wide')));
    await open(page, { snapshot: s });
    await expect(title(page)).toContainText('are failing.');
    await expect(row(page, 'Wide')).toContainText('and 20 more parts');
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  });
}

test('the map has the link only where teia serves it', async ({ page }) => {
  await open(page);
  await page.getByRole('link', { name: 'Whole map' }).click();
  await expect(page.getByRole('link', { name: 'Journeys in words' })).toBeVisible();
  await page.evaluate(() => {
    const w = window as unknown as { TeiaUI: { mount(host: HTMLElement, options: object): unknown } };
    const host = document.body.appendChild(document.createElement('div'));
    host.id = 'panel';
    w.TeiaUI.mount(host, { mode: 'panel', answer: 'answer.html' });
  });
  await expect(page.locator('#panel #answerLink')).toBeHidden();
});

// ---------------------------------------------------------- one journey

const knot = (page: Page, id: string) => page.locator(`[data-part="${id}"]`);
const outside = (id: string) => node(id, '', { kind: 'external', visibility: 'partial', labels: { team: '' } });
/** Two services at the same step, and a third party only the second one calls. */
const shop = () => snapshot([
  node('web', 'checkout'), node('basket', 'checkout'), node('payments', 'checkout', { health: 'failing', reasons: full }), outside('card'),
], [edge('web', 'basket'), edge('web', 'payments', { health: 'failing', reason: 'charge the card', errorRate: .2 }), edge('payments', 'card'), edge('basket', 'payments', { state: 'ghost', declared: false })]);

test('a journey: a line leaves the part that calls, not its column', async ({ page }) => {
  const { errors, asked } = await open(page, { snapshot: shop() }, '?journey=checkout');
  await expect(title(page)).toHaveText('Checkout is failing.');
  await expect(page.locator('.sight')).toContainText('This journey has 4 parts: teia sees 3 first-hand and sees 1 third party only from the outside (card).');
  await expect(knot(page, 'card')).toContainText('Called by payments.');
  await expect(knot(page, 'payments')).toContainText('Failing: 97% of connections in use.');
  await expect(page.locator('.wires path')).toHaveCount(3);
  // The last line drawn between the last two steps ends at card and starts level with payments.
  const start = await page.evaluate(() => {
    const root = document.querySelector('#teia')!.shadowRoot!, walk = root.querySelector('.walk')!.getBoundingClientRect();
    const middle = (id: string) => { const b = root.querySelector(`[data-part="${id}"]`)!.getBoundingClientRect(); return b.top + b.height / 2 - walk.top; };
    const paths = [...root.querySelectorAll('.wires path')].map(p => p.getAttribute('d')!.match(/[\d.]+/g)!.map(Number));
    const into = paths.filter(p => Math.abs(p.at(-1)! - middle('card')) < 1);
    return { n: into.length, off: Math.abs(into[0][1] - middle('payments')), other: Math.abs(into[0][1] - middle('basket')) };
  });
  expect(start.off).toBeLessThan(1);
  expect(start.other).toBeGreaterThan(20);
  await expect(page.getByRole('link', { name: 'basket → payments' })).toHaveAttribute('href', /select=basket-%3Epayments/);
  await expect(page.locator('main')).not.toContainText(/\bcause/i);
  await expect(page).toHaveTitle('Checkout · teia');
  // The journey page has no use for stored rounds, so it does not ask.
  expect(asked.filter(a => a.includes('history'))).toEqual([]);
  expect(errors).toEqual([]);
});

test('a journey on a phone: steps run down and say who calls whom', async ({ page }) => {
  for (const width of [390, 320]) {
    await page.setViewportSize({ width, height: 844 });
    await page.unrouteAll();
    await open(page, { snapshot: shop() }, '?journey=checkout');
    await expect(page.getByText('Step 3')).toBeVisible();
    await expect(page.locator('.wires')).toBeHidden();
    await expect(knot(page, 'card')).toContainText('Called by payments.');
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  }
});

test('a journey in every other state', async ({ page }) => {
  const s = snapshot([node('a', 'fine'), node('b', 'slow', { health: 'degraded' }), node('c', 'hidden', { visibility: 'partial' }), node('d', 'half'), node('db', '', { kind: 'database', visibility: 'partial' }), node('x', 'ring'), node('y', 'ring')],
    [edge('d', 'db'), edge('x', 'y'), edge('y', 'x')]);
  for (const [journey, first, says] of [
    ['fine', 'Fine is working.', 'No part is past its health rule.'],
    ['slow', 'Slow is degraded.', 'b is degraded, and teia was not told why.'],
    ['hidden', 'Hidden: teia cannot tell.', 'teia sees too little of this journey to rule it out'],
    ['half', 'Half shows no problem in sight.', 'No part teia can judge is past its health rule.'],
    ['ring', 'Ring is working.', 'Called by y.'],
  ]) {
    await page.unrouteAll();
    await open(page, { snapshot: s }, `?journey=${journey}`);
    await expect(title(page)).toHaveText(first);
    await expect(page.locator('main')).toContainText(says);
    if (journey === 'hidden') await expect(page.locator('#teia')).not.toContainText(/healthy|working/i);
  }
});

test('a journey nobody has, and one that disappears while the page is open', async ({ page }) => {
  await open(page, { snapshot: failing() }, '?journey=chekout');
  await expect(title(page)).toHaveText('teia finds no journey called “chekout”.');
  await expect(page.locator('main')).not.toContainText('What a call goes through');
  await page.getByRole('link', { name: 'Checkout' }).click();
  await expect(title(page)).toHaveText('Checkout is failing.');

  await push(page, snapshot([node('web', 'browse')]));
  await expect(title(page)).toHaveText('“checkout” is no longer on the map.');
  await expect(page.locator('.rest')).toContainText(/teia last saw it at \d\d:\d\d:\d\d\./);
  await expect(page.locator('.only-heard[role="status"]')).toHaveText('“checkout” is no longer on the map.');
  await expect(page.locator('[data-part]')).toHaveCount(0);
  await expect(page.locator('.wires path')).toHaveCount(0);
  await push(page, failing());
  await expect(title(page)).toHaveText('Checkout is failing.');
});

test('a journey by keyboard, through a live update', async ({ page }) => {
  await open(page, { snapshot: well() }, '?journey=checkout');
  await expect(title(page)).toHaveText('Checkout is working.');
  await knot(page, 'db').focus();
  await push(page, failing());
  await expect(title(page)).toHaveText('Checkout is failing.');
  await expect(knot(page, 'db')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/\?journey=checkout&select=db$/);
});

test('a journey of 64 parts in 300: short at first, whole on request, quick to redraw', async ({ page }) => {
  const s = many(), extra = Array.from({ length: 60 }, (_, i) => node(`wide-${i}`, 'wide'));
  s.nodes = [...s.nodes.slice(0, 236), ...extra, node('door', 'wide'), node('m', 'wide'), node('n', 'wide'), node('z-db', '', { kind: 'database', health: 'failing', reasons: full })];
  const ids = new Set(s.nodes.map(n => n.id));
  s.edges = [...s.edges.filter(e => ids.has(e.from) && ids.has(e.to)), ...extra.map(n => edge('door', n.id)), edge('door', 'm'), edge('m', 'n'), edge('n', 'z-db', { health: 'failing' })];
  await open(page, { snapshot: s }, '?journey=wide');
  await expect(knot(page, 'z-db')).toBeVisible();
  await expect(page.getByText('and 53 more, none in trouble')).toBeVisible();
  await page.getByRole('button', { name: 'Show all 64 parts' }).click();
  await expect(page.locator('[data-part]')).toHaveCount(64);
  await expect(page.getByRole('button', { name: 'Show fewer parts' })).toBeFocused();
  s.nodes[240].health = 'degraded';
  const ms = await page.evaluate(next => { const start = performance.now(); (window as unknown as StreamWindow).push(next); return performance.now() - start; }, s);
  test.info().annotations.push({ type: 'redraw', description: `${Math.round(ms)} ms` });
  expect(ms).toBeLessThan(1000); // a guard against a runaway, not a benchmark
});

test('a way in without journeys, and an address that names its cluster and label', async ({ page }) => {
  await open(page, { snapshot: snapshot([node('web', ''), node('orders', '')], [edge('web', 'orders')]) });
  await page.getByRole('link', { name: 'Through web' }).click();
  await expect(title(page)).toHaveText('What comes in through web is working.');
  await expect(page.getByRole('link', { name: 'Open the map' })).toHaveAttribute('href', /journey=from%3Aweb/);

  await page.unrouteAll();
  const s = snapshot([node('web', '', { labels: { flow: 'a:b' } })]);
  const { asked } = await open(page, { snapshot: s, clusters: ['north', 'south'] }, '?journey=a%3Ab&journeyKey=flow&cluster=south&theme=dark');
  await expect(title(page)).toHaveText('A:b is working.');
  expect(asked).toContain('api/v1/snapshot?cluster=south');
  for (const name of ['All journeys', 'Open the map']) await expect(page.getByRole('link', { name })).toHaveAttribute('href', /(?=.*cluster=south)(?=.*theme=dark)(?=.*journeyKey=flow)/);
  await page.getByRole('link', { name: 'Open the map' }).click();
  await expect(page.locator('.node')).toHaveCount(1);
  await expect(page.getByRole('link', { name: 'This journey in words' })).toHaveAttribute('href', /(?=.*journey=a%3Ab)(?=.*journeyKey=flow)(?=.*cluster=south)/);
});

test('a journey with hostile names stays text', async ({ page }) => {
  const evil = '<img src=x onerror="window.owned=1">';
  const s = snapshot([node(evil, evil, { labels: { team: evil } }), node(`${evil}2`, evil, { health: 'failing', reasons: full })], [edge(evil, `${evil}2`, { state: 'ghost', reason: evil, health: 'failing' }), edge(`${evil}2`, evil, { state: 'stale' })]);
  for (const journey of [evil, `${evil}!`]) {
    await page.unrouteAll();
    const { errors } = await open(page, { snapshot: s }, `?journey=${encodeURIComponent(journey)}`);
    await expect(title(page)).toContainText('<img src=x');
    await expect(page.locator('img')).toHaveCount(0);
    expect(await page.evaluate(() => 'owned' in window)).toBe(false);
    expect(errors).toEqual([]);
  }
});
