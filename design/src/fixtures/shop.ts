// The invented shop every screen shows, in the states that matter. It borrows
// its names from teia's lab (lab/compose.yaml).
import type { TeiaChange, TeiaEdge, TeiaFinding, TeiaNode, TeiaSnapshot } from '../../../plugins/grafana/src/teia/teia-ui';
import { type Clock, clockAt, edge, evidence, node, reason, snapshot, sourceStates } from './build';

const now = (secondsAgo = 0) => clockAt(Date.now() - secondsAgo * 1000);
const team = (name: string, journey?: string, more: Record<string, string> = {}) => ({ team: name, namespace: name, ...(journey ? { journey } : {}), ...more });

function shopNodes(at: Clock): TeiaNode[] {
  return [
    node(at, 'edge-proxy', { tech: 'envoy', requestRate: 148, latencyP50Ms: 9, latencyP95Ms: 41, labels: team('platform') }),
    node(at, 'web', { tech: 'frontend', requestRate: 96.4, latencyP50Ms: 38, latencyP95Ms: 164, labels: team('storefront', 'browse') }),
    node(at, 'orders', { requestRate: 24.6, latencyP50Ms: 31, latencyP95Ms: 118, labels: team('checkout', 'checkout') }),
    node(at, 'payments', { requestRate: 11.8, latencyP50Ms: 64, latencyP95Ms: 212, labels: team('checkout', 'checkout') }),
    node(at, 'catalog', { requestRate: 71.2, latencyP50Ms: 6, latencyP95Ms: 27, labels: team('storefront', 'browse') }),
    node(at, 'inventory', { requestRate: 24.1, latencyP50Ms: 8, latencyP95Ms: 33, labels: team('checkout', 'checkout') }),
    node(at, 'recommendations', { requestRate: 38.5, latencyP50Ms: 18, latencyP95Ms: 74, labels: team('storefront', 'browse') }),
    node(at, 'email-worker', { tech: 'job', requestRate: 11.6, latencyP50Ms: 22, latencyP95Ms: 90, labels: team('messaging', 'receipts') }),
    node(at, 'orders-db', {
      kind: 'database', tech: 'postgresql', requestRate: 49.3, latencyP50Ms: 2, latencyP95Ms: 9, sources: ['orders-db explorer', 'prometheus', 'kubernetes'], labels: team('checkout'),
      addresses: ['orders-db.checkout.svc'],
      measures: [{ cause: 'saturation', what: 'connections used', value: 31, max: 100 }, { cause: 'locks', what: 'sessions waiting on locks', value: 0 }],
      evidence: [evidence(at, 'orders-db explorer', ['saturation: connections used', 'locks: sessions waiting on locks']), evidence(at, 'prometheus', ['requestRate', 'errorRate', 'latency']), evidence(at, 'kubernetes')],
    }),
    node(at, 'catalog-cache', { kind: 'cache', tech: 'redis', requestRate: 212, latencyP50Ms: 0.4, latencyP95Ms: 1.1, labels: team('storefront') }),
    node(at, 'order-events', { kind: 'queue', tech: 'kafka', requestRate: 12.2, labels: team('messaging') }),
    node(at, 'card-processor', { kind: 'external', tech: 'external', visibility: 'partial', requestRate: 11.8, latencyP50Ms: 58, latencyP95Ms: 190 }),
  ];
}

function shopEdges(at: Clock): TeiaEdge[] {
  const pg = { protocol: 'postgresql', port: 5432 };
  return [
    edge(at, 'edge-proxy', 'web', 'ok', 96.4, { latencyP50Ms: 40, latencyP95Ms: 170, reason: 'serve the shop' }),
    edge(at, 'web', 'catalog', 'ok', 71.2, { port: 8080, latencyP50Ms: 7, latencyP95Ms: 29, reason: 'show products' }),
    edge(at, 'web', 'orders', 'ok', 24.6, { port: 8080, latencyP50Ms: 33, latencyP95Ms: 121, reason: 'place and list orders' }),
    edge(at, 'web', 'recommendations', 'ok', 38.5, { port: 8080, latencyP50Ms: 19, latencyP95Ms: 77, reason: 'suggest products' }),
    edge(at, 'recommendations', 'catalog-cache', 'ok', 76, { protocol: 'redis', port: 6379, latencyP95Ms: 1.2, reason: 'read what is popular' }),
    edge(at, 'catalog', 'catalog-cache', 'ok', 136, { protocol: 'redis', port: 6379, latencyP95Ms: 1.1, reason: 'keep products close' }),
    edge(at, 'orders', 'payments', 'ok', 11.8, { port: 8080, latencyP50Ms: 66, latencyP95Ms: 220, reason: 'charge the customer' }),
    edge(at, 'orders', 'inventory', 'ok', 24.1, { port: 8080, latencyP50Ms: 9, latencyP95Ms: 35, reason: 'reserve the items' }),
    edge(at, 'orders', 'orders-db', 'ok', 49.3, { ...pg, latencyP50Ms: 2, latencyP95Ms: 9, reason: 'persist orders' }),
    edge(at, 'orders', 'order-events', 'ok', 12.2, { protocol: 'kafka', latencyP95Ms: 6, reason: 'publish order events' }),
    edge(at, 'email-worker', 'order-events', 'ok', 11.6, { protocol: 'kafka', latencyP95Ms: 12, reason: 'send the receipts' }),
    edge(at, 'payments', 'card-processor', 'ok', 11.8, { protocol: 'https', port: 443, latencyP50Ms: 58, latencyP95Ms: 190, reason: 'card processor (third party)' }),
  ];
}

const staleNotifications = (at: Clock): Pick<TeiaSnapshot, 'nodes' | 'edges'> => ({
  nodes: [node(at, 'notifications', { visibility: 'none', health: 'unknown', sources: ['declared'], labels: team('messaging') })],
  edges: [edge(at, 'orders', 'notifications', 'stale', 0, { reason: 'e-mail the receipt' })],
});

const FIX_NOTIFICATIONS: TeiaFinding = {
  id: 'stale-orders-notifications', rule: 'stale-flow', kind: 'drift', severity: 'info', subject: 'orders->notifications',
  title: 'orders declares a call to notifications that was not observed', detail: 'orders reports its own telemetry and made no call to notifications in the discovery window.',
  fix: { summary: 'Remove it from the flows file only if the dependency is gone. For rare or batch calls, set expectedFrequency (for example 24h) and inspect original observation history before treating silence as drift.' },
};
const FIX_INVENTORY: TeiaFinding = {
  id: 'undeclared-inventory-db', rule: 'undeclared-flow', kind: 'drift', severity: 'warning', subject: 'inventory->orders-db',
  title: 'inventory calls orders-db but it is not declared', detail: 'Either the flows file is out of date or this communication was never meant to exist. Both are worth knowing.',
  fix: { summary: "If it is expected, add it to inventory's flows file.", language: 'yaml', snippet: '    - to: resource:default/orders-db\n      kind: database\n      protocol: postgresql\n      port: 5432\n      reason: TODO' },
};

const changesOf = (at: Clock): TeiaChange[] => [
  { id: 'c1', at: at(420), type: 'edge.added', subject: 'inventory->orders-db', to: 'ghost', message: 'inventory started calling orders-db (not declared)' },
  { id: 'c2', at: at(1310), type: 'node.visibility', subject: 'orders-db', from: 'partial', to: 'full', message: 'orders-db is now seen first-hand' },
  { id: 'c3', at: at(1312), type: 'finding.resolved', subject: 'orders-db', message: 'Resolved: teia can look inside orders-db' },
];

/** Everything healthy; one call nobody declared and one declaration nobody saw. */
export function healthy(secondsAgo = 0): TeiaSnapshot {
  const at = now(secondsAgo), stale = staleNotifications(at);
  const nodes = [...shopNodes(at), ...stale.nodes];
  const edges = [...shopEdges(at), ...stale.edges, edge(at, 'inventory', 'orders-db', 'ghost', 3.4, { protocol: 'postgresql', port: 5432, latencyP95Ms: 11 })];
  return snapshot(at, { nodes, edges, findings: [FIX_INVENTORY, FIX_NOTIFICATIONS], changes: changesOf(at), sources: sourceStates(at, ['prometheus', 'loki/access-logs', 'orders-db explorer', 'kubernetes', 'declared'], nodes.length, edges.length) });
}

/** The database runs out of connections; everything above it slows down or fails. */
export function failing(secondsAgo = 0): TeiaSnapshot {
  const at = now(secondsAgo), base = healthy(secondsAgo);
  const full = reason('saturation', 'failing', 0.97, 0.9, '97 of 100 connections in use', { what: 'connections used', unit: 'share', evidence: [evidence(at, 'orders-db explorer', ['saturation: connections used'])] });
  const locks = reason('locks', 'degraded', 14, 5, '14 sessions waiting on locks, held by nightly-report', { what: 'sessions waiting on locks', via: 'nightly-report', evidence: [evidence(at, 'orders-db explorer', ['locks: sessions waiting on locks'])] });
  const slow = reason('latency', 'degraded', 2840, 1000, 'p95 of 2.8 s, above the 1 s rule', { what: 'p95', via: 'orders-db', rule: 'default', evidence: [evidence(at, 'prometheus', ['latency'])] });
  const errors = reason('errors', 'failing', 0.182, 0.05, '18% of calls fail, above the 5% rule', { what: 'error rate', rule: 'default', evidence: [evidence(at, 'prometheus', ['errorRate'])] });
  const nodes = base.nodes.map(n => {
    if (n.id === 'orders-db') return { ...n, health: 'failing' as const, latencyP95Ms: 1920, reasons: [full, locks], measures: [{ cause: 'saturation' as const, what: 'connections used', value: 97, max: 100 }, { cause: 'locks' as const, what: 'sessions waiting on locks', value: 14, via: 'nightly-report' }] };
    if (n.id === 'orders') return { ...n, health: 'failing' as const, errorRate: 0.182, latencyP50Ms: 640, latencyP95Ms: 2840, reasons: [errors, slow] };
    return n;
  });
  const edges = base.edges.map(e => {
    if (e.from === 'orders' && e.to === 'orders-db') return { ...e, health: 'failing' as const, errorRate: 0.21, latencyP95Ms: 1920, reasons: [reason('errors', 'failing', 0.21, 0.05, '21% of calls fail, above the 5% rule', { what: 'error rate' })] };
    if (e.from === 'web' && e.to === 'orders') return { ...e, health: 'failing' as const, errorRate: 0.182, latencyP95Ms: 2860, reasons: [errors] };
    return e;
  });
  nodes.push(node(at, 'nightly-report', { visibility: 'partial', health: 'unknown', errorsUnknown: true, sources: ['orders-db explorer'], evidence: [evidence(at, 'orders-db explorer', ['topology'])], labels: team('finance') }));
  edges.push(edge(at, 'nightly-report', 'orders-db', 'ghost', 0, { protocol: 'postgresql', port: 5432, health: 'unknown', errorsUnknown: true, signals: ['database'], sources: ['orders-db explorer'], evidence: [evidence(at, 'orders-db explorer', ['topology'])] }));
  const findings: TeiaFinding[] = [
    { id: 'blind-nightly', rule: 'no-telemetry', kind: 'blind-spot', severity: 'warning', subject: 'nightly-report', title: 'nightly-report has no telemetry of its own',
      detail: 'teia only knows about it through what others report (orders-db explorer). Anything it calls that those sources cannot see is missing from the graph.',
      fix: { summary: 'Instrument it with an OpenTelemetry SDK or agent pointing at your collector. If changing the app is not an option, Grafana Beyla (eBPF) instruments it without code changes.', language: 'shell', snippet: 'OTEL_SERVICE_NAME=nightly-report\nOTEL_EXPORTER_OTLP_ENDPOINT=http://otel-collector:4318\nOTEL_TRACES_EXPORTER=otlp' } },
    FIX_INVENTORY, FIX_NOTIFICATIONS,
  ];
  return { ...base, nodes, edges, findings, changes: [
    { id: 'f1', at: at(38), type: 'node.health', subject: 'orders', from: 'healthy', to: 'failing', message: 'orders went from healthy to failing' },
    { id: 'f2', at: at(53), type: 'node.health', subject: 'orders-db', from: 'degraded', to: 'failing', message: 'orders-db went from degraded to failing' },
    ...changesOf(at),
  ] };
}

const BLIND = ['payments', 'inventory', 'recommendations', 'email-worker', 'catalog-cache', 'order-events'];
/** The same shop with little telemetry: most components are known only from their callers. */
export function blind(): TeiaSnapshot {
  const at = now(), base = healthy();
  const nodes = base.nodes.map(n => {
    if (n.id === 'orders-db' || BLIND.includes(n.id)) return { ...n, visibility: 'partial' as const, measures: [], labels: team(n.labels?.team ?? ''), sources: ['prometheus', 'kubernetes'], evidence: [evidence(at, 'prometheus', ['requestRate', 'errorRate', 'latency']), evidence(at, 'kubernetes')] };
    return n;
  });
  // What a blind component calls cannot be seen: those lines fall back to what was declared, or are gone.
  const edges = base.edges.filter(e => !(e.from === 'inventory' && e.state === 'ghost')).map(e => BLIND.includes(e.from)
    ? edge(at, e.from, e.to, 'stale', 0, { protocol: e.protocol, port: e.port, reason: e.reason }) : e);
  nodes.push(
    node(at, 'price-import', { visibility: 'none', health: 'unknown', tech: 'job', labels: team('storefront') }),
    node(at, 'address:203.0.113.24', { kind: 'unknown', visibility: 'partial', health: 'unknown', errorsUnknown: true, sources: ['loki/access-logs'] }),
  );
  edges.push(edge(at, 'address:203.0.113.24', 'catalog', 'ghost', 4.2, { errorsUnknown: true, health: 'unknown', signals: ['logs'], sources: ['loki/access-logs'], evidence: [evidence(at, 'loki/access-logs', ['topology', 'requestRate'])] }));
  const findings: TeiaFinding[] = [
    { id: 'unknown-client', rule: 'unresolved-address', kind: 'blind-spot', severity: 'warning', subject: 'address:203.0.113.24', title: 'Unknown client 203.0.113.24 talks to catalog',
      detail: 'The address is not in any inventory source, so it is probably outside the platform teia watches (a VM, a laptop, another cluster).',
      fix: { summary: 'Name it with an alias, and declare it in a flows file if the communication is expected.', language: 'yaml', snippet: 'aliases:\n  "address:203.0.113.24": name-of-that-client' } },
    ...['payments', 'inventory', 'recommendations', 'email-worker'].map((id): TeiaFinding => ({
      id: `blind-${id}`, rule: 'no-telemetry', kind: 'blind-spot', severity: 'warning', subject: id, title: `${id} has no telemetry of its own`,
      detail: 'teia only knows about it through what others report (prometheus, kubernetes). Anything it calls that those sources cannot see is missing from the graph.',
      fix: { summary: 'Instrument it with an OpenTelemetry SDK or agent pointing at your collector. If changing the app is not an option, Grafana Beyla (eBPF) instruments it without code changes.', language: 'shell', snippet: `OTEL_SERVICE_NAME=${id}\nOTEL_EXPORTER_OTLP_ENDPOINT=http://otel-collector:4318\nOTEL_TRACES_EXPORTER=otlp` },
    })),
    { id: 'blind-db', rule: 'datastore-unexplored', kind: 'blind-spot', severity: 'info', subject: 'orders-db', title: 'Reached database orders-db but cannot look inside it',
      detail: 'teia knows orders-db from its instrumented callers (orders). Clients without telemetry, such as batch jobs or legacy apps, stay invisible until teia can ask the database itself who is connected.',
      fix: { summary: 'Create a monitoring login for teia and add a postgres explorer for this node.', language: 'yaml', snippet: 'sources:\n  postgres:\n    - node: orders-db\n      dsn: postgres://teia:${TEIA_PG_PASSWORD}@orders-db:5432/postgres' } },
  ];
  return snapshot(at, { nodes, edges, findings });
}

/** A week earlier: no recommendations, a call that has since gone, and a database teia could not look into. */
export function lastWeek(): TeiaSnapshot {
  const at = clockAt(Date.now() - 7 * 86_400_000), base = healthy();
  const retime = <T extends TeiaNode | TeiaEdge>(x: T): T => ({ ...x, evidence: x.evidence?.map(e => ({ ...e, collectedAt: at(3), ...(e.evaluatedAt ? { evaluatedAt: at(4), oldestSampleAt: at(12) } : {}) })) });
  const nodes = base.nodes.filter(n => n.id !== 'recommendations').map(retime).map(n => n.id === 'orders-db' ? { ...n, visibility: 'partial' as const, measures: [] } : n);
  nodes.push(node(at, 'legacy-stock', { requestRate: 6.1, labels: team('checkout') }));
  const edges = base.edges.filter(e => e.from !== 'recommendations' && e.to !== 'recommendations' && e.state !== 'ghost').map(retime);
  edges.push(edge(at, 'inventory', 'legacy-stock', 'ok', 6.1, { latencyP95Ms: 48, reason: 'read the old stock count' }));
  return snapshot(at, { round: 198, nodes, edges });
}

/** Sources answer, and none has reported a call yet. */
export function empty(): TeiaSnapshot {
  const at = now();
  return snapshot(at, { round: 1, nodes: [], edges: [], sources: [
    { name: 'prometheus', type: 'prometheus', state: 'degraded', message: 'No service graph metrics found: teia looked for traces_service_graph_request_total and beyla_http_client_*', nodes: 0, edges: 0, lastSuccessAt: at(3) },
    { name: 'loki/access-logs', type: 'query', state: 'error', message: 'HTTP 401 from the server: check the token in the config', nodes: 0, edges: 0 },
  ], findings: [{ id: 'source-loki', rule: 'source', kind: 'source', severity: 'critical', subject: 'loki/access-logs', title: 'Source loki/access-logs (query) failed', detail: 'HTTP 401 from the server: check the token in the config', fix: { summary: 'Check that teia can reach it and that the address in the config is right. Everything this source would show is missing from the graph until then.' } }] });
}
