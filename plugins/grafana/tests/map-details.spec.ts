import { expect, test } from '@playwright/test';
import type { TeiaSnapshot } from '../src/teia/teia-ui';
import { graphFixture, mountFixture } from './teia.fixture';

// A small shop: short lines, one busy one, and names of everyday length.
function shop(): TeiaSnapshot {
  const base = graphFixture(1);
  const names = ['edge-proxy', 'web', 'catalog', 'orders', 'worker', 'cache', 'payments', 'queue', 'orders-db'];
  const calls: Array<[string, string, number, number]> = [
    ['edge-proxy', 'web', 96.4, 170], ['web', 'catalog', 71.2, 29], ['web', 'orders', 24.6, 121], ['catalog', 'cache', 1360, 1.1],
    ['orders', 'payments', 11.8, 220], ['orders', 'queue', 12.2, 6], ['worker', 'queue', 11.6, 12], ['payments', 'orders-db', 49.3, 190],
  ];
  return {
    ...base,
    nodes: names.map(id => ({ ...base.nodes[0], id, labels: {}, health: id === 'orders' ? 'failing' : 'healthy', reasons: id === 'orders' ? base.nodes[0].reasons : [], requestRate: 24, latencyP95Ms: 30 })),
    edges: calls.map(([from, to, requestRate, latencyP95Ms]) => ({ from, to, state: 'ok', health: 'healthy', declared: true, observed: true, requestRate, errorRate: 0, latencyP95Ms, signals: ['metrics'], sources: ['metrics'] })),
  };
}

// What a tag, an arrowhead, a card or a notice covers on the screen.
type Box = { left: number; right: number; top: number; bottom: number };
const overlaps = (a: Box, b: Box) => Math.min(a.right, b.right) - Math.max(a.left, b.left) > 0.5 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 0.5;

test.use({ reducedMotion: 'reduce' });

test("a card's name starts where its second line starts", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const root = await mountFixture(page, shop());
  const starts = await root.locator('.node').evaluateAll(nodes => nodes.map(n => ['.title', '.sub'].map(part => (n.querySelector(part) as SVGTextElement).getBBox().x)));
  expect(starts).toHaveLength(9);
  for (const [title, sub] of starts) expect(Math.abs(title - sub)).toBeLessThan(1);
});

test('a value on a line leaves every arrowhead in sight', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const root = await mountFixture(page, shop());
  await expect(root.locator('.value-tag')).toHaveCount(8);
  const boxes = await root.locator('#map').evaluate(map => ({
    tags: [...map.querySelectorAll('.value-tag rect')].map(r => r.getBoundingClientRect().toJSON()),
    arrows: [...map.querySelectorAll<SVGPathElement>('.edge path.line')].map(line => {
      const scale = line.getScreenCTM()!, tip = line.getPointAtLength(line.getTotalLength()).matrixTransform(scale);
      const size = 7 * Number(line.getAttribute('stroke-width')) * scale.a;
      return { left: tip.x - size, right: tip.x, top: tip.y - size / 2, bottom: tip.y + size / 2 };
    }),
  }));
  expect(boxes.arrows).toHaveLength(8);
  expect(boxes.tags.filter(tag => boxes.arrows.some(arrow => overlaps(tag, arrow)))).toEqual([]);
});

test('the reason on a line between two close cards is not cut by them', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const snapshot = shop();
  const slow = { cause: 'latency' as const, health: 'degraded' as const, value: 791, limit: 500, unit: 'ms', via: 'orders-db', summary: 'p95 791 ms, over 500 ms, waiting on orders-db' };
  for (const e of snapshot.edges) { e.health = 'degraded'; e.reasons = [slow]; }
  const root = await mountFixture(page, snapshot);
  const boxes = await root.locator('#map').evaluate(map => {
    const box = (e: Element) => e.getBoundingClientRect().toJSON();
    return {
      tags: [...map.querySelectorAll('.why-tag')].filter(t => !t.closest('.node')).map(t => ({ ...box(t.querySelector('rect')!), text: t.querySelector('text')!.textContent, title: t.querySelector('title')!.textContent })),
      cards: [...map.querySelectorAll('.node .card')].map(box),
    };
  });
  expect(boxes.tags).toHaveLength(8);
  expect(boxes.tags.filter(tag => boxes.cards.some(card => overlaps(tag, card)))).toEqual([]);
  for (const tag of boxes.tags) {
    expect(tag.text).toContain('p95 791 ms');
    expect(tag.title).toContain('orders-db');
  }
});

test('a phone shows names people can tell apart', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const root = await mountFixture(page, shop());
  const names = await root.locator('.node .title').allTextContents();
  expect(names.sort()).toEqual(['cache', 'catalog', 'edge-pr…', 'orders', 'orders-…', 'payments', 'queue', 'web', 'worker'].sort());
  const boxes: Box[] = await root.locator('.node .title').evaluateAll(titles => titles.map(t => t.getBoundingClientRect().toJSON()));
  expect(boxes.filter((a, i) => boxes.some((b, j) => i !== j && overlaps(a, b)))).toEqual([]);
});

// Large enough to open grouped: columns × rows groups that fill the height.
function grouped(columns: number, rows: number): TeiaSnapshot {
  const snapshot = graphFixture(1300);
  snapshot.nodes.forEach((node, i) => { node.labels = { 'k8s.namespace': `area-${Math.floor(i / (1300 / columns))}-${i % 130 % rows}` }; });
  // Only the calls straight ahead, so each row of groups stays a row.
  const index = (id: string) => Number(id.slice(-4));
  snapshot.edges = snapshot.edges.filter(e => index(e.to) - index(e.from) === 130);
  return snapshot;
}

for (const [viewport, columns, rows] of [[{ width: 1440, height: 900 }, 4, 6], [{ width: 390, height: 844 }, 2, 24]] as const) {
  test(`the notice covers no card at ${viewport.width} px`, async ({ page }) => {
    await page.setViewportSize(viewport);
    const root = await mountFixture(page, grouped(columns, rows));
    const notice = root.locator('#mapHelp');
    await expect(notice).toContainText('Grouped by k8s.namespace: 1300 components');
    const box = (await notice.evaluate(n => n.getBoundingClientRect().toJSON())) as Box;
    const cards: Box[] = await root.locator('.node .card, .why-tag rect').evaluateAll(all => all.map(c => c.getBoundingClientRect().toJSON()).filter(b => b.width > 0));
    expect(cards.length).toBeGreaterThan(0);
    expect(cards.filter(card => overlaps(card, box))).toEqual([]);
  });
}
