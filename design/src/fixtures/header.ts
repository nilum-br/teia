import type { TeiaSnapshot } from '../../../plugins/grafana/src/teia/teia-ui';
import { failing, healthy, lastWeek } from './shop';

const relabel = (s: TeiaSnapshot, labels: (old: Record<string, string>) => Record<string, string>): TeiaSnapshot =>
  ({ ...s, nodes: s.nodes.map(n => ({ ...n, labels: labels(n.labels ?? {}) })) });

/** Names as long as real platforms make them, and alike until their last word. */
export const LONG = {
  journey: 'subscription-renewal-and-payment-retry-europe-central',
  namespace: 'platform-commerce-subscriptions-production-eu-central-1',
  team: 'commerce-subscriptions-and-recurring-billing-platform',
};
export const longNames = () => relabel(failing(), l => l.team === 'checkout' ? { ...l, journey: LONG.journey, namespace: LONG.namespace, team: LONG.team } : l);

/** Nobody labelled a journey: the common first install. */
export const noJourneys = () => relabel(healthy(), ({ journey: _journey, ...rest }) => rest);

export const sourceDown = (): TeiaSnapshot => {
  const s = failing();
  return { ...s, sources: s.sources.map((x, i) => i === 0 ? { ...x, state: 'error' as const, message: 'context deadline exceeded' } : x) };
};

/** Calls carry a tenant, so the map can be cut to the calls of one. */
export const sliced = (slice?: string): TeiaSnapshot => {
  const s = healthy(), tenant = slice?.split(':')[1];
  const base = { ...s, dimensions: { tenant: ['acme', 'globex', 'initech'] } };
  if (!tenant) return base;
  const kept = ['web', 'orders', 'payments', 'orders-db'];
  return { ...base, nodes: s.nodes.filter(n => kept.includes(n.id)), edges: s.edges.filter(e => kept.includes(e.from) && kept.includes(e.to)),
    slice: { selector: { tenant }, matched: true, metrics: 'scoped', sources: ['prometheus'], excluded: ['orders-db explorer'] } };
};

export const CLUSTERS = ['production-eu', 'production-us', 'staging'];
export const oneCluster = (): TeiaSnapshot => ({ ...healthy(), cluster: CLUSTERS[0] });

export const stored = (): Record<string, TeiaSnapshot> => {
  const s = lastWeek();
  return { 'round-198': { ...s, timeMode: 'historical', history: { id: 'round-198', recordedAt: s.generatedAt, availability: 'stored-snapshot', nodes: {}, edges: {} } } };
};
