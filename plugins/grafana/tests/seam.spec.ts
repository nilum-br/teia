import { type Page, expect, test } from '@playwright/test';
import type { TeiaSnapshot } from '../src/teia/teia-ui';
import { type FixtureWindow, mountFixture } from './teia.fixture';

// "Declared vs seen": the flows files left of the seam, the traffic right of it.
const at = '2026-10-15T12:00:00Z';
type Node = TeiaSnapshot['nodes'][number];
type Edge = TeiaSnapshot['edges'][number];
const node = (id: string, extra: Partial<Node> = {}): Node => ({ id, kind: 'service', health: 'healthy', visibility: 'full', labels: {}, sources: ['metrics'], ...extra });
const edge = (from: string, to: string, state: Edge['state']): Edge => ({
  from, to, state, declared: state !== 'ghost', observed: state !== 'stale', health: state === 'stale' ? 'unknown' : 'healthy',
  requestRate: state === 'stale' ? 0 : 10, signals: state === 'stale' ? [] : ['metrics'], sources: ['metrics'],
});
const snapshot = (extra: Partial<TeiaSnapshot> = {}): TeiaSnapshot => ({
  round: 1, generatedAt: at, timeMode: 'current', findings: [], sources: [], coverage: { visibility: 1, declared: 1, observed: 1 },
  nodes: [node('web'), node('orders'), node('stock'), node('mail', { visibility: 'none', health: 'unknown' }), node('db', { kind: 'database' })],
  edges: [edge('web', 'orders', 'ok'), edge('orders', 'stock', 'ok'), edge('orders', 'mail', 'stale'), edge('stock', 'db', 'ghost')],
  ...extra,
});
const seam = (page: Page) => page.getByRole('separator', { name: /^Seam/ });
const open = async (page: Page, data = snapshot()) => {
  const host = await mountFixture(page, data);
  await page.getByRole('button', { name: 'Declared vs seen' }).click();
  await expect(seam(page)).toHaveAttribute('aria-valuenow', '50');
  return host;
};
const card = (id: string) => `#viewport .node[data-id="${id}"]`;
const places = (page: Page) => page.locator('#viewport .node').evaluateAll(all => Object.fromEntries(all.map(g => [(g as SVGElement).dataset.id, g.getAttribute('transform')])));

test('draws both sides from one snapshot and closes back to the same map', async ({ page }) => {
  await mountFixture(page, snapshot());
  await expect(page.locator(card('web'))).not.toHaveClass(/enter/);
  const map = () => page.locator('#viewport').evaluate(g => (g.parentNode as Element).id + g.outerHTML);
  const before = await map();
  const button = page.getByRole('button', { name: 'Declared vs seen' });
  await button.click();
  await expect(page.locator('#seamFlows .node')).toHaveCount(4); // no flows file names the db
  await expect(page.locator('#seamFlows .edge')).toHaveCount(3);
  await expect(page.locator(card('mail'))).toBeHidden();
  await expect(page.locator('#seamBar')).toContainText('1 declared, not seen');
  await expect(page.locator('#seamBar')).toContainText('1 seen, not declared');
  await button.click();
  await expect(seam(page)).toHaveCount(0);
  await expect.poll(map).toBe(before);
});

test('moves by pointer and by keyboard, and stays inside the map', async ({ page }) => {
  await open(page);
  const box = (await page.locator('#seamLine .grip').boundingBox())!, stage = (await page.locator('#stage').boundingBox())!;
  const x = box.x + box.width / 2, y = box.y + box.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + stage.width * 0.2, y, { steps: 4 });
  await expect(seam(page)).toHaveAttribute('aria-valuenow', '70');
  await page.mouse.move(x + stage.width * 2, y);
  await page.mouse.up();
  await expect(seam(page)).toHaveAttribute('aria-valuenow', '100');
  await expect(seam(page)).toBeFocused();
  for (const [key, value] of [['ArrowLeft', 98], ['PageDown', 88], ['Home', 0], ['ArrowLeft', 0], ['ArrowRight', 2], ['End', 100]] as const) {
    await page.keyboard.press(key);
    await expect(seam(page)).toHaveAttribute('aria-valuenow', String(value));
  }
  expect(new URL(page.url()).searchParams.get('seam')).toBe('100');
});

test('a new round keeps the seam and every card where they were', async ({ page }) => {
  await open(page);
  await seam(page).press('PageUp');
  const before = await places(page), next = snapshot({ round: 2 });
  next.nodes.push(node('newcomer'));
  next.edges.push(edge('orders', 'newcomer', 'ghost'));
  await page.evaluate(data => (window as FixtureWindow).fixture.update(data), next);
  await expect(page.locator('#seamBar')).toContainText('2 seen, not declared');
  await expect(seam(page)).toHaveAttribute('aria-valuenow', '60');
  expect(await places(page)).toMatchObject(before);
});

test('a font that arrives late changes neither side, the focus nor an open list', async ({ page }) => {
  await page.addInitScript(() => {
    history.replaceState(null, '', '?seam=100');
    const load = FontFace.prototype.load;
    FontFace.prototype.load = function () {
      return new Promise((resolve, reject) => { (window as Window & { releaseFont?: () => void }).releaseFont = () => { load.call(this).then(resolve, reject); }; });
    };
  });
  await mountFixture(page, snapshot());
  await expect(seam(page)).toHaveAttribute('aria-valuenow', '100');
  await expect(page.locator(card('mail'))).toBeHidden();
  await page.getByText('1 declared, not seen').last().click();
  // A card under the flows files' side shows its keyboard focus on its copy.
  await page.keyboard.press('Tab');
  await page.locator(card('web')).focus();
  await expect(page.locator('#seamFlows .node.focus')).toHaveCount(1);

  const drawn = await page.locator(card('web')).evaluateHandle(g => g.querySelector('.why-tag, title')!.firstChild);
  await page.evaluate(() => (window as Window & { releaseFont?: () => void }).releaseFont!());
  await page.waitForFunction(old => !old!.isConnected, drawn); // the cards were measured again
  await expect(page.locator(card('mail'))).toBeHidden();
  const titles = (side: string) => page.locator(`${side} .node .title`).evaluateAll(all => all.map(t => t.outerHTML).sort());
  const map = await titles('#viewport');
  for (const title of await titles('#seamFlows')) expect(map).toContain(title);
  await expect(page.locator('#seamFlows .node.focus')).toHaveCount(1);
  await expect(page.locator(card('web'))).toBeFocused();
  await expect(page.locator('.seam-list[data-side="flows"]')).toHaveAttribute('open', '');
});

test('does not say a call is gone when its caller is a blind spot', async ({ page }) => {
  const data = snapshot();
  data.nodes[1] = node('orders', { visibility: 'partial' });
  await open(page, data);
  await expect(page.locator('#seamBar')).toContainText('1 declared, cannot tell');
  await expect(page.locator('#seamBar')).not.toContainText('declared, not seen');
  await expect(page.locator(card('mail'))).toBeVisible(); // the traffic's side keeps it
  await page.getByText('1 declared, cannot tell').click();
  await page.getByRole('button', { name: 'orders → mail', exact: true }).click();
  await expect(page.locator('#pane-details')).toContainText('That does not mean it stopped');
});

test('says so when there are no flows files, and when both sides agree', async ({ page }) => {
  await open(page, snapshot({ edges: [edge('web', 'orders', 'ghost')] }));
  await expect(page.locator('#seamBar')).toContainText('No flows file declares a call on this map');
  const agree = snapshot({ round: 2, nodes: [node('web'), node('orders')], edges: [edge('web', 'orders', 'ok')] });
  await page.evaluate(data => (window as FixtureWindow).fixture.update(data), agree);
  await expect(page.locator('#seamBar')).toContainText('The flows files and the traffic agree on every call.');
});

test('stays out of the Grafana panel', async ({ page }) => {
  await mountFixture(page, snapshot(), { mode: 'panel' });
  await expect(page.locator(card('web'))).toBeVisible();
  await expect(page.locator('#seamBtn, #seamBar, #seamLine')).toHaveCount(0);
});

test.describe('touch', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });
  test('a finger drags the seam without scrolling the page', async ({ page }) => {
    await open(page);
    const box = (await page.locator('#seamLine .grip').boundingBox())!;
    expect(Math.round(Math.min(box.width, box.height))).toBeGreaterThanOrEqual(44);
    const stage = (await page.locator('#stage').boundingBox())!;
    const cdp = await page.context().newCDPSession(page), y = box.y + 22;
    const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', x?: number) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: x === undefined ? [] : [{ x, y }] });
    await touch('touchStart', box.x + 22);
    for (let step = 1; step <= 6; step++) {
      await touch('touchMove', box.x + 22 - (step / 6) * 0.2 * stage.width);
    }
    await touch('touchEnd');
    await expect(seam(page)).toHaveAttribute('aria-valuenow', '30');
    expect(await page.evaluate(() => scrollX + scrollY)).toBe(0);
  });
});
