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

test('one journey failing leads to the map with the part selected, and back', async ({ page }) => {
  await open(page, { snapshot: failing() });
  await expect(title(page)).toHaveText('Checkout is failing.');
  await expect(row(page, 'Checkout')).toContainText('18% of the calls coming in fail.');
  await expect(row(page, 'Checkout')).toContainText('db: 97% of connections in use. The call to “save the order” is failing.');
  await expect(row(page, 'Checkout')).toContainText('Team data. For 1 min.');
  await expect(row(page, 'Browse')).toContainText('Working');
  await expect(page.locator('main')).not.toContainText(/\bcause/i);
  await page.getByRole('link', { name: 'Checkout', exact: true }).click();
  await expect(page).toHaveURL(/\/apps\/teia\/\?journey=checkout&select=db$/);
  await expect(page.locator('#pane-details h2').first()).toContainText('db');
  await page.getByRole('link', { name: 'Journeys in words' }).click();
  await expect(title(page)).toHaveText('Checkout is failing.');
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
  await expect(page.getByRole('link', { name: 'Shop', exact: true })).toHaveAttribute('href', /journeyKey=team/);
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
  expect(await pressed()).toBe('By team');
  await page.getByRole('link', { name: 'Shop', exact: true }).click();
  await expect(page).toHaveURL(/journeyKey=team/);
  await page.getByRole('link', { name: 'Journeys in words' }).click();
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
