// A platform of many services in namespaces, built by rule so its size is a number.
import type { TeiaEdge, TeiaNode, TeiaSnapshot } from '../../../plugins/grafana/src/teia/teia-ui';
import { clockAt, edge, node, reason, snapshot } from './build';

// From the edge inwards: a namespace calls only namespaces in the next tier.
const TIERS = [['storefront', 'partners', 'support', 'content'], ['checkout', 'catalog', 'search', 'accounts', 'returns', 'loyalty'], ['payments', 'pricing', 'inventory', 'delivery', 'media', 'identity'], ['fraud', 'billing', 'tax', 'warehouse', 'messaging', 'reports']];
const AREAS = TIERS.flat();
const ROLES = ['api', 'worker', 'sync', 'gateway', 'rules', 'export', 'index', 'views'];

/** `count` components in 22 namespaces; each is called inside its own, and some call the next tier. */
export function platform(count: number): TeiaSnapshot {
  const at = clockAt(Date.now());
  const nodes: TeiaNode[] = [], edges: TeiaEdge[] = [], areas = new Map<string, string[]>();
  for (let i = 0; i < count; i++) {
    const area = AREAS[i % AREAS.length], turn = Math.floor(i / AREAS.length);
    const role = ROLES[turn % ROLES.length], id = `${area}-${role}${turn >= ROLES.length ? '-' + (Math.floor(turn / ROLES.length) + 1) : ''}`;
    const store = turn % 9 === 8, bad = i % 97 === 41, blind = i % 13 === 5;
    nodes.push(node(at, id, {
      ...(store ? { kind: 'database', tech: i % 2 ? 'postgresql' : 'mongodb' } : {}), requestRate: 1 + (i * 37 % 190) / 4, latencyP95Ms: 8 + i * 13 % 160, visibility: blind ? 'partial' : 'full',
      labels: { 'k8s.namespace': area, team: area }, health: bad ? 'failing' : 'healthy',
      ...(bad ? { errorRate: 0.09, reasons: [reason('errors', 'failing', 0.09, 0.05, '9% of calls fail, above the 5% rule', { what: 'error rate' })] } : {}),
    }));
    const siblings = areas.get(area) ?? [];
    if (siblings.length) edges.push(edge(at, siblings[turn % 3 && siblings.length > 2 ? 1 + turn % 2 : 0], id, i % 11 === 3 ? 'ghost' : 'ok', 1 + i * 7 % 40, { latencyP95Ms: 12 + i % 90 }));
    const next = TIERS[TIERS.findIndex(t => t.includes(area)) + 1];
    if (next && turn < 6 && !store) {
      const other = [`${next[(i + turn * 5) % next.length]}-api`];
      edges.push(edge(at, id, other[0], i % 17 === 4 ? 'stale' : 'ok', i % 17 === 4 ? 0 : 2 + i % 30, { latencyP95Ms: 20 + i % 70 }));
    }
    areas.set(area, [...siblings, id]);
  }
  return snapshot(at, { nodes, edges });
}
