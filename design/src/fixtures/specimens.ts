// One card or line per state, for the design system pages.
import type { TeiaSnapshot } from '../../../plugins/grafana/src/teia/teia-ui';
import type { Places } from '../teia/Specimen';
import { clockAt, edge, node, reason, snapshot } from './build';

const at = () => clockAt(Date.now());

export const LINE_PLACES: Places = Object.fromEntries(['seen', 'undeclared', 'declared', 'degraded', 'failing'].flatMap((id, i) =>
  [[`${id}-caller`, { x: 0, y: i * 104 }], [`${id}-callee`, { x: 460, y: i * 104 }]]));
export function lines(): TeiaSnapshot {
  const t = at(), pair = (id: string) => [`${id}-caller`, `${id}-callee`] as const;
  const slow = reason('latency', 'degraded', 1240, 1000, 'p95 of 1.2 s, above the 1 s rule', { what: 'p95' });
  const errors = reason('errors', 'failing', 0.12, 0.05, '12% of calls fail, above the 5% rule', { what: 'error rate' });
  return snapshot(t, {
    nodes: Object.keys(LINE_PLACES).map(id => node(t, id, { requestRate: id.startsWith('declared') ? 0 : 24, visibility: id === 'declared-callee' ? 'none' : 'full', health: id === 'declared-callee' ? 'unknown' : 'healthy' })),
    edges: [
      edge(t, ...pair('seen'), 'ok', 24, { latencyP95Ms: 35 }), edge(t, ...pair('undeclared'), 'ghost', 3.4, { latencyP95Ms: 11 }), edge(t, ...pair('declared'), 'stale'),
      edge(t, ...pair('degraded'), 'ok', 18, { health: 'degraded', latencyP95Ms: 1240, reasons: [slow] }), edge(t, ...pair('failing'), 'ok', 24, { health: 'failing', errorRate: 0.12, latencyP95Ms: 310, reasons: [errors] }),
    ],
  });
}

export const CARD_PLACES: Places = {
  'first-hand': { x: 0, y: 0 }, 'blind-spot': { x: 236, y: 0 }, 'no-traffic': { x: 472, y: 0 }, 'third-party': { x: 708, y: 0 },
  healthy: { x: 0, y: 106 }, degraded: { x: 236, y: 106 }, failing: { x: 472, y: 106 }, 'not-measured': { x: 708, y: 106 },
  'blind-and-failing': { x: 0, y: 212 }, 'a-very-long-component-name': { x: 236, y: 212 }, database: { x: 472, y: 212 }, queue: { x: 708, y: 212 },
};
export function cards(): TeiaSnapshot {
  const t = at();
  const slow = reason('latency', 'degraded', 1240, 1000, 'p95 of 1.2 s, above the 1 s rule', { what: 'p95' });
  const full = reason('saturation', 'failing', 0.97, 0.9, '97 of 100 connections in use', { what: 'connections used', unit: 'share' });
  const errors = reason('errors', 'failing', 0.12, 0.05, '12% of calls fail, above the 5% rule', { what: 'error rate' });
  return snapshot(t, { edges: [], nodes: [
    node(t, 'first-hand', { requestRate: 24.6 }), node(t, 'blind-spot', { requestRate: 11.8, visibility: 'partial' }), node(t, 'no-traffic', { visibility: 'none', health: 'unknown' }),
    node(t, 'healthy', { requestRate: 71.2 }), node(t, 'degraded', { requestRate: 24.1, health: 'degraded', latencyP95Ms: 1240, reasons: [slow] }),
    node(t, 'failing', { kind: 'database', tech: 'postgresql', requestRate: 49.3, health: 'failing', reasons: [full], measures: [{ cause: 'saturation', what: 'connections used', value: 97, max: 100 }] }),
    node(t, 'not-measured', { requestRate: 4.2, health: 'unknown', errorsUnknown: true }),
    node(t, 'blind-and-failing', { requestRate: 11.8, visibility: 'partial', health: 'failing', errorRate: 0.12, reasons: [errors] }), node(t, 'a-very-long-component-name', { requestRate: 2.1 }),
    node(t, 'database', { kind: 'database', tech: 'mongodb', requestRate: 86 }), node(t, 'third-party', { kind: 'external', tech: 'external', visibility: 'partial', requestRate: 11.8 }), node(t, 'queue', { tech: 'kafka', kind: 'queue', requestRate: 12.2 }),
  ] });
}

export const CHOICE_PLACES: Places = { caller: { x: 0, y: 0 }, selected: { x: 330, y: 0 }, elsewhere: { x: 660, y: 0 } };
export function choice(): TeiaSnapshot {
  const t = at();
  return snapshot(t, { nodes: Object.keys(CHOICE_PLACES).map(id => node(t, id, { requestRate: 24.6 })), edges: [edge(t, 'caller', 'selected', 'ok', 24.6, { latencyP95Ms: 35 })] });
}
