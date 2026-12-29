import { expect, type Locator, type Page, test } from '@playwright/test';
import type { TeiaMountOptions, TeiaSnapshot } from '../src/teia/teia-ui';
import { type FixtureWindow, graphFixture, mountFixture, openMenuOf } from './teia.fixture';

// The two rows above the map: what they always say, what a menu holds, and
// that a narrowed map never passes for the whole one.
const API = { api: '/api/v1/', stream: false };
const LONG = 'subscription-renewal-and-payment-retry-';
const HOSTILE = '<img src=x onerror="window.hacked=1">';
const VIEWS = [{ width: 1440, height: 900 }, { width: 1366, height: 650 }, { width: 768, height: 1024 }, { width: 390, height: 844 }, { width: 320, height: 640 }];

const relabel = (journeys: (i: number) => string | undefined, count = 14) => {
  const s = graphFixture(count);
  s.nodes.forEach((n, i) => { const labels = { ...n.labels }, journey = journeys(i); delete labels.journey; n.labels = journey ? { ...labels, journey } : labels; });
  return s;
};

/** teia's own page, answered from here. */
async function openPage(page: Page, snapshot: TeiaSnapshot, options: TeiaMountOptions = {}, answers: Record<string, unknown> = {}) {
  await page.route('**/api/v1/**', route => {
    const path = new URL(route.request().url()).pathname.replace('/api/v1/', '');
    const body = answers[path] ?? { snapshot, changes: [], history: { enabled: false, snapshots: [] } }[path];
    return body ? route.fulfill({ json: body }) : route.fulfill({ status: 404, body: '' });
  });
  const root = await mountFixture(page, snapshot, { ...API, ...options });
  await expect(root.locator('.node').first()).toBeVisible();
  return root;
}
const heightOver = async (root: Locator) => (await root.locator('#stage').boundingBox())!.y - (await root.boundingBox())!.y;
const inside = async (root: Locator, item: Locator) => {
  const a = (await root.boundingBox())!, b = (await item.boundingBox())!;
  expect(b.x).toBeGreaterThanOrEqual(a.x - 0.5); expect(b.y).toBeGreaterThanOrEqual(a.y - 0.5);
  expect(b.x + b.width).toBeLessThanOrEqual(a.x + a.width + 0.5); expect(b.y + b.height).toBeLessThanOrEqual(a.y + a.height + 0.5);
};

// Control, and the button that opens its menu: at most one step away.
const PAGE = ['#answerLink', '.ring >> nth=0', '.ring >> nth=1', '.ring >> nth=2', '.ring >> nth=3', '#seamBtn', '#live', '#search', '#filterBtn', '#exploreBtn', '#stepsBtn'];
const MENUS: Record<string, string[]> = {
  '#liveMenuBtn': ['#timeContext', '#liveBtn', '#historyBtn', '#sourcesBtn'],
  '#viewBtn': ['#groupBy', '#valuesBtn', '#flowBtn'],
  '#exportBtn': ['#shareBtn', '[data-export="png"]', '[data-export="svg"]'],
};

for (const mode of ['page', 'panel'] as const) for (const view of VIEWS) {
  test(`every control is there, in view or one menu away: ${mode} ${view.width}`, async ({ page }, info) => {
    await page.setViewportSize(mode === 'panel' ? { ...view, height: 360 } : view);
    const answer = { answer: 'answer.html' } as TeiaMountOptions;
    const root = mode === 'page' ? await openPage(page, graphFixture(), answer) : await mountFixture(page, graphFixture(), { mode, theme: 'light' });
    for (const selector of mode === 'page' ? PAGE : PAGE.filter(s => s !== '#answerLink' && s !== '#seamBtn')) {
      await expect(root.locator(selector), selector).toBeInViewport({ ratio: 1 });
    }
    for (const [button, controls] of Object.entries(MENUS)) {
      await root.locator(button).click();
      await expect(root.locator(button)).toHaveAttribute('aria-expanded', 'true');
      await inside(root, root.locator('.menu.open .menu-list'));
      for (const selector of controls) {
        if (mode === 'panel' && selector === '#historyBtn') { await expect(root.locator(selector)).toBeHidden(); continue; }
        await root.locator(selector).scrollIntoViewIfNeeded();
        await expect(root.locator(selector), selector).toBeInViewport({ ratio: 1 });
      }
      await page.screenshot({ path: info.outputPath(`menu-${button.slice(1)}.png`), animations: 'disabled' });
      await page.keyboard.press('Escape');
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  });
}

// What the four rows of controls took before was 154 px at 1440 and 261 px at 390.
for (const [view, whole, narrowed] of [[VIEWS[0], 90, 90], [VIEWS[1], 90, 120], [VIEWS[2], 90, 125], [VIEWS[3], 125, 205], [VIEWS[4], 150, 230]] as const) {
  test(`leaves the height to the map at ${view.width}`, async ({ page }) => {
    await page.setViewportSize(view);
    const root = await openPage(page, graphFixture(), { answer: 'answer.html' } as TeiaMountOptions);
    expect(await heightOver(root)).toBeLessThanOrEqual(whole);
    await root.locator('#filterBtn').click();
    await root.locator('#filterPanel').getByRole('button', { name: /^checkout/ }).first().click();
    await page.keyboard.press('Escape');
    await expect(root.locator('.fchip')).toHaveCount(1);
    expect(await heightOver(root)).toBeLessThanOrEqual(narrowed);
  });
}

for (const width of [1100, 1250, 1366]) {
  test(`hides no word there is room for, once its font arrived (${width}px)`, async ({ page }) => {
    await page.setViewportSize({ width, height: 650 });
    await page.addInitScript(() => {
      const load = FontFace.prototype.load;
      FontFace.prototype.load = function () {
        return new Promise((resolve, reject) => { (window as Window & { releaseFont?: () => void }).releaseFont = () => { load.call(this).then(resolve, reject); }; });
      };
    });
    const root = await openPage(page, graphFixture(), { answer: 'answer.html' } as TeiaMountOptions);
    // The fewest steps that keep the first row whole, tried one by one.
    const steps = () => root.locator('header').evaluate(header => {
      const search = header.querySelector<HTMLElement>('.search')!, first = header.querySelector<HTMLElement>('.brand')!, used = header.dataset.squeeze;
      const needed = ['0', '1', '2', '3', '4'].find(step => { header.dataset.squeeze = step; return search.offsetTop < first.offsetTop + first.offsetHeight; });
      header.dataset.squeeze = used;
      return { used, needed };
    });
    // As if the fallback font had been much wider than this one.
    await root.locator('header').evaluate(header => { header.dataset.squeeze = '4'; });
    await page.evaluate(() => (window as Window & { releaseFont?: () => void }).releaseFont!());
    await expect.poll(async () => { const { used, needed } = await steps(); return used === needed; }).toBe(true);
  });
}

test('menus open, close and give the focus back', async ({ page }) => {
  const root = await openPage(page, graphFixture());
  const live = root.locator('#liveMenuBtn'), view = root.locator('#viewBtn');
  await live.focus(); await page.keyboard.press('Enter');
  await expect(root.locator('#liveBtn')).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(live).toBeFocused();
  await expect(live).toHaveAttribute('aria-expanded', 'false');
  // One at a time, and Filter counts as one.
  await live.click(); await view.click();
  await expect(root.locator('.menu.open')).toHaveCount(1);
  await root.locator('#filterBtn').click();
  await expect(root.locator('.menu.open')).toHaveCount(0);
  await expect(root.locator('#filterPanel')).toBeVisible();
  await view.click();
  await expect(root.locator('#filterPanel')).toBeHidden();
  // A click on the map, and Tab past the last control, close it too.
  await page.mouse.click(5, 600);
  await expect(root.locator('.menu.open')).toHaveCount(0);
  await view.click();
  await root.locator('#flowBtn').focus(); await page.keyboard.press('Tab');
  await expect(root.locator('.menu.open')).toHaveCount(0);
  await expect(root.locator('#exportBtn')).toBeFocused();
  // A switch leaves its menu open; an action closes it and goes where it leads.
  await view.click(); await root.locator('#valuesBtn').click();
  await expect(root.locator('#viewList')).toBeVisible();
  await live.click(); await root.locator('#sourcesBtn').click();
  await expect(root.locator('#pane-sources')).toBeVisible();
  await expect(root.locator('.menu.open')).toHaveCount(0);
  await expect(root.locator('#tab-sources')).toBeFocused();
});

test('a click elsewhere on the page closes a menu of a panel', async ({ page }) => {
  const root = await mountFixture(page, graphFixture(), { mode: 'panel' });
  await page.evaluate(() => { const other = document.createElement('p'); other.id = 'other'; other.textContent = 'another panel'; document.body.prepend(other); });
  await root.locator('#viewBtn').click();
  await page.locator('#other').click();
  await expect(root.locator('.menu.open')).toHaveCount(0);
});

test('dialogs give the focus back to a button in view', async ({ page }) => {
  const root = await openPage(page, graphFixture(), {}, { history: { enabled: true, retentionSeconds: 3600, snapshots: [] } });
  await root.locator('#liveMenuBtn').click(); await root.locator('#historyBtn').click();
  await expect(root.locator('#historyDialog')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(root.locator('#liveMenuBtn')).toBeFocused();
  await root.locator('#exportBtn').click(); await root.locator('#shareBtn').click();
  await expect(root.locator('#shareDialog')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(root.locator('#exportBtn')).toBeFocused();
});

test('shortcuts work without opening anything', async ({ page }) => {
  const root = await openPage(page, graphFixture());
  const flow = root.locator('#flowBtn'), values = root.locator('#valuesBtn');
  const were = [await flow.getAttribute('aria-pressed'), await values.getAttribute('aria-pressed')];
  await page.keyboard.press('v'); await page.keyboard.press('Space');
  await expect(values).not.toHaveAttribute('aria-pressed', were[1]!);
  await expect(flow).not.toHaveAttribute('aria-pressed', were[0]!);
  await page.keyboard.press('j');
  await expect(root.locator('#filterPanel')).toBeVisible();
  await page.keyboard.press('Escape');
  await page.mouse.click(5, 600); // a button in focus keeps its keys
  await page.keyboard.press('/');
  await expect(root.locator('#search')).toBeFocused();
});

for (const width of [1440, 390]) {
  test(`filters in use stay in sight, whatever their names (${width}px)`, async ({ page }, info) => {
    await page.setViewportSize({ width, height: 844 });
    const root = await openPage(page, relabel(i => i % 2 ? LONG + 'europe' : i % 4 ? LONG + 'america' : HOSTILE));
    await expect(root.locator('.fchip')).toHaveCount(0);
    await expect(root.locator('.headline')).toHaveCount(0);
    await root.locator('#filterBtn').click();
    const pick = async (key: string) => root.locator('#filterPanel').locator(`[data-filter-key='${key.replaceAll('\\', '\\\\')}']`).click();
    for (const j of [LONG + 'europe', LONG + 'america', HOSTILE]) await pick(JSON.stringify(['journey', j]));
    await root.locator('#filterPanel').getByText('Advanced filters').click();
    await pick('state:stale'); await pick('signal:metrics');
    await page.keyboard.press('Escape');
    const chips = root.locator('.fchip');
    await expect(chips).toHaveCount(5);
    await expect(root.locator('#filterBtn')).toContainText('5');
    for (const chip of await chips.all()) {
      await inside(root, chip);
      expect(await chip.evaluate(e => { const b = e.querySelector('button')!.getBoundingClientRect(), r = e.getBoundingClientRect(); return b.right <= r.right + 0.5 && b.width > 0; })).toBe(true);
    }
    // Two names alike until their last word are still told apart, and read in full on hover.
    const ends = await chips.locator('.name > :last-child').allTextContents();
    expect(ends.some(t => t.endsWith('europe'))).toBe(true); expect(ends.some(t => t.endsWith('america'))).toBe(true);
    for (const end of await chips.locator('.name > :nth-child(2)').all()) expect(await end.evaluate(e => e.scrollWidth <= e.clientWidth + 1 || getComputedStyle(e).overflow === 'visible')).toBe(true);
    await expect(chips.first()).toHaveAttribute('title', new RegExp(LONG));
    expect(await page.evaluate(() => (window as unknown as { hacked?: number }).hacked)).toBeUndefined();
    expect(await root.evaluate(host => host.shadowRoot!.querySelectorAll('header img, .toolbar img').length)).toBe(0);
    await page.screenshot({ path: info.outputPath('filters.png'), animations: 'disabled' });
    await chips.first().getByRole('button').click();
    await expect(chips).toHaveCount(4);
    await root.getByRole('button', { name: 'Clear all', exact: true }).click();
    await expect(chips).toHaveCount(0);
    await expect(root.locator('.node')).toHaveCount(14);
  });
}

test('the title of the frame ends inside it, whole when it fits', async ({ page }) => {
  const long = LONG.repeat(4);
  const root = await openPage(page, relabel(i => i % 2 ? long + 'europe' : i % 4 ? long + 'america' : 'checkout'));
  await root.locator('#filterBtn').click();
  const pick = (journey: string) => root.locator('#filterPanel').locator(`[data-filter-key='${JSON.stringify(['journey', journey])}']`).click();
  await pick('checkout');
  const name = root.locator('#viewport .frame-name');
  await expect(name).toHaveText('checkout');
  await expect(name.locator('title')).toHaveCount(0);
  for (const journey of [long + 'europe', long + 'america']) await pick(journey);
  await page.keyboard.press('Escape');
  await expect(root.locator('.fchip')).toHaveCount(3);
  for (const text of await root.locator('#viewport :is(.frame-name, .frame-stats)').all()) {
    expect(await text.evaluate(e => {
      const frame = e.parentElement!.querySelector<SVGRectElement>('.frame')!.getBBox(), own = (e as SVGTextElement).getBBox();
      return frame.x + frame.width - own.x - own.width;
    })).toBeGreaterThan(0);
  }
  await expect(name.locator('title')).toContainText(long + 'america');
});

test('a great many filters scroll, with Clear all and the map still in view', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const root = await openPage(page, relabel(i => `journey-number-${i}`, 40));
  await root.locator('#filterBtn').click();
  const keys = await root.locator(`#filterPanel [data-filter-key^='["journey"']`).evaluateAll(all => all.map(e => e.getAttribute('data-filter-key')!));
  for (const key of keys.slice(0, 20)) await root.locator(`#filterPanel [data-filter-key='${key.replaceAll('\\', '\\\\')}']`).click();
  await page.keyboard.press('Escape');
  await expect(root.locator('.fchip')).toHaveCount(Math.min(20, keys.length));
  await expect(root.getByRole('button', { name: 'Clear all', exact: true })).toBeInViewport({ ratio: 1 });
  expect((await root.locator('#stage').boundingBox())!.height).toBeGreaterThan(500);
});

test('a filtered map says how much of the whole it shows, and what is wrong in it', async ({ page }) => {
  const root = await openPage(page, graphFixture());
  await root.locator('.jtab', { hasText: 'checkout' }).click();
  await expect(root.locator('.headline')).toContainText(/\d+ of 14 components/);
  await root.locator('.headline').getByRole('button', { name: 'go to' }).click();
  await expect(root.locator('.node.sel')).toHaveCount(1);
  await root.getByRole('button', { name: 'Clear all', exact: true }).click();
  await root.locator('.ring').nth(1).click();
  await expect(root.locator('.headline')).toContainText(/0 of \d+ connections/);
});

test('journeys that do not fit the row are counted, and Filter has them all', async ({ page }) => {
  await page.setViewportSize({ width: 1000, height: 800 });
  const root = await openPage(page, relabel(i => `a-journey-with-a-long-name-${i}`, 20));
  const more = root.locator('#moreInFilter');
  const shown = await root.locator('.jtab:visible').count();
  expect(shown).toBeGreaterThan(0);
  await expect(more).toHaveText(`+${20 - shown} in Filter`);
  await more.click();
  await expect(root.locator(`#filterPanel [data-filter-key^='["journey"']`)).toHaveCount(20);
  await page.keyboard.press('Escape');
  await page.setViewportSize({ width: 1440, height: 800 });
  await expect.poll(() => root.locator('.jtab:visible').count()).toBeGreaterThan(shown);
});

test('no journey label: the row offers none', async ({ page }) => {
  const root = await openPage(page, relabel(() => undefined));
  await expect(root.locator('.jtab')).toHaveCount(0);
  await expect(root.locator('.scope .caption')).toHaveCount(0);
});

test('says how old the data is in every state', async ({ page }) => {
  const down = { ...graphFixture(), sources: [{ name: 'metrics', type: 'prometheus', state: 'error' as const, message: 'timeout', nodes: 0, edges: 0 }] };
  // A panel gets its data pushed; there the age is since it arrived.
  const root = await mountFixture(page, down, { mode: 'panel' });
  await expect(root.locator('#live')).toContainText(/received \d+s ago · 1 source down/);
  await expect(root.locator('#sourcesBtn')).toContainText('1 down');
  await openMenuOf(root, '#liveBtn');
  await root.locator('#liveBtn').click();
  await expect(root.locator('#live')).toContainText(/paused · \d+s ago · 1 source down/);
  await page.evaluate(() => (window as FixtureWindow).fixture.setStatus('Query failed: Bad Gateway. The map shows the last data received.'));
  await page.setViewportSize({ width: 320, height: 500 });
  await expect(root.locator('#live')).toContainText('The map shows the last data received.');
  await inside(root, root.locator('#liveMenuBtn'));
});

test('a stored round is named by its date, not by an age', async ({ page }) => {
  const past: TeiaSnapshot = { ...graphFixture(), timeMode: 'historical', history: { id: 'r1', recordedAt: '2026-10-15T12:00:00Z', availability: 'stored-snapshot', nodes: {}, edges: {} } };
  const root = await openPage(page, graphFixture(), {}, { history: { enabled: true, retentionSeconds: 3600, snapshots: [{ id: 'r1', generatedAt: past.generatedAt, nodes: 14, edges: 24 }] }, 'history/r1': past });
  await root.locator('#liveMenuBtn').click(); await root.locator('#historyBtn').click();
  await root.locator('[data-history-id="r1"]').click();
  await expect(root.locator('#live')).toHaveText('historical snapshot · 2026-10-15 12:00 UTC');
});

for (const width of [1440, 390]) {
  test(`several clusters keep the header whole (${width}px)`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    const root = await openPage(page, { ...graphFixture(), cluster: 'production-europe-central' }, {}, { clusters: { clusters: [{ name: 'production-europe-central' }, { name: 'staging' }] } });
    await expect(root.locator('#clusterPick')).toBeInViewport({ ratio: 1 });
    for (const selector of ['#search', '#liveMenuBtn', '#seamBtn', '#filterBtn', '#exportBtn']) await expect(root.locator(selector), selector).toBeInViewport({ ratio: 1 });
    expect(await heightOver(root)).toBeLessThanOrEqual(width === 390 ? 160 : 90);
  });
}
