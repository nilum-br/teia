// What the arrival has to survive: a good day, a bad one, a platform teia
// barely sees, a first install, and a large company. Invented like the rest.
import type { TeiaChange, TeiaEdge, TeiaNode, TeiaSnapshot } from '../../../plugins/grafana/src/teia/teia-ui';
import { clockAt, edge, node, reason, snapshot } from './build';
import { failing, healthy, lastWeek } from './shop';

export type Scene = { snapshot: TeiaSnapshot; changes?: TeiaChange[]; before?: TeiaSnapshot };
const shape = (base: TeiaSnapshot, nodes: TeiaNode[], edges: TeiaEdge[]): TeiaSnapshot => ({ ...base, nodes, edges });

/** Every journey seen end to end. */
export function well(): Scene {
  const base = healthy();
  const snap = shape(base, base.nodes.filter(n => n.id !== 'notifications'), base.edges.filter(e => e.to !== 'notifications'));
  return { snapshot: { ...snap, findings: base.findings.filter(f => f.rule !== 'stale-flow') }, before: lastWeek() };
}

/** orders-db runs out of connections 14 minutes ago and takes checkout with it. */
export function oneFailing(): Scene {
  const at = clockAt(Date.now());
  const changes = [
    { id: 'l1', at: at(14 * 60), type: 'node.health', subject: 'orders-db', from: 'healthy', to: 'failing', message: 'orders-db is failing' },
    { id: 'l2', at: at(13 * 60), type: 'node.health', subject: 'orders', from: 'healthy', to: 'failing', message: 'orders is failing' },
  ];
  return { snapshot: { ...failing(), changes: [] }, changes, before: lastWeek() };
}

/** Callers' telemetry only, for most of the shop. Nothing looks wrong, which proves little. */
export function mostlyBlind(): Scene {
  const base = healthy();
  const seen = new Set(['web', 'catalog', 'orders']);
  const nodes = base.nodes.map(n => seen.has(n.id) || n.kind === 'external' || n.visibility === 'none' ? n
    : { ...n, visibility: 'partial' as const, measures: [], ...(n.id === 'email-worker' ? { health: 'unknown' as const, errorsUnknown: true } : {}) });
  const known = new Set(nodes.filter(n => n.visibility === 'full').map(n => n.id));
  const edges = base.edges.filter(e => e.state !== 'ghost').map(e => known.has(e.from) || e.from === 'edge-proxy' ? e
    : { ...e, state: 'stale' as const, observed: false, health: 'unknown' as const, requestRate: 0, errorRate: 0 });
  return { snapshot: { ...shape(base, nodes, edges), findings: base.findings.filter(f => f.id !== 'undeclared-inventory-db') } };
}

/** A first install: traffic is coming in, and nobody has written a label or a flows file yet. */
export function noJourneys(): Scene {
  const base = healthy();
  const nodes = base.nodes.filter(n => n.id !== 'notifications').map(n => ({ ...n, labels: { 'k8s.namespace': n.labels?.namespace ?? '' }, visibility: n.kind === 'service' || n.kind === 'external' ? n.visibility : 'partial' as const, measures: [] }));
  const edges = base.edges.filter(e => e.to !== 'notifications').map(e => ({ ...e, state: 'ghost' as const, declared: false, reason: undefined }));
  return { snapshot: { ...shape(base, nodes, edges), findings: [] } };
}

const NAMES = ['account-opening', 'address-change', 'basket', 'browse', 'cancellation', 'card-renewal', 'checkout', 'click-and-collect', 'credit-check', 'delivery-tracking', 'exchange', 'fraud-review', 'gift-cards', 'guest-checkout', 'invoicing', 'loyalty-points', 'marketplace', 'newsletter', 'order-history', 'partner-feed', 'password-reset', 'payout', 'price-alerts', 'product-reviews', 'promotions', 'receipts', 'recommendations', 'refunds', 'reorder', 'returns', 'search', 'seller-onboarding', 'sign-in', 'stock-sync', 'store-finder', 'subscriptions', 'support-chat', 'tax-reports', 'wallet', 'wishlist'];
const TEAMS = ['identity', 'storefront', 'payments', 'fulfilment', 'growth', 'partners', 'finance', 'support'];
const ROLES = ['api', 'rules', 'worker', 'sync', 'views', 'notify', 'export', 'audit'];

/** 40 journeys over 300 parts: three failing, two of them on one shared database; two degraded; some out of sight. */
export function fortyJourneys(): Scene {
  const at = clockAt(Date.now()), nodes: TeiaNode[] = [], edges: TeiaEdge[] = [];
  const full = reason('saturation', 'failing', 0.98, 0.9, '98% connections used, over 90%', { what: 'connections used', unit: 'share' });
  nodes.push(node(at, 'edge-proxy', { tech: 'envoy', requestRate: 900, labels: { team: 'platform' } }));
  nodes.push(node(at, 'ledger-db', { kind: 'database', tech: 'postgresql', health: 'failing', requestRate: 240, reasons: [full], labels: { team: 'payments' } }));
  NAMES.forEach((name, i) => {
    const team = TEAMS[i * 5 % TEAMS.length], size = 5 + i % 4, ids = ROLES.slice(0, size).map(r => `${name}-${r}`);
    const onLedger = name === 'refunds' || name === 'payout', slow = name === 'search' || name === 'stock-sync', errs = name === 'sign-in';
    const dark = ['partner-feed', 'tax-reports', 'seller-onboarding'].includes(name), dim = i % 6 === 2;
    ids.forEach((id, k) => {
      const hit = (onLedger || errs || slow) && k === 0;
      nodes.push(node(at, id, {
        requestRate: 4 + i * 7 % 40, latencyP95Ms: 20 + i * 11 % 90, labels: { journey: name, ...(name === 'stock-sync' ? {} : { team }) },
        ...(dark || (dim && k === 2) ? { visibility: 'partial' as const, ...(dark ? { health: 'unknown' as const, errorsUnknown: true } : {}) } : {}),
        ...(hit && !slow ? { health: 'failing' as const, errorRate: 0.12, reasons: [reason('errors', 'failing', 0.12, 0.05, '12% errors, over 5.0%', { what: 'error rate', ...(onLedger ? { via: 'ledger-db' } : {}) })] } : {}),
        ...(hit && slow ? { health: 'degraded' as const, latencyP95Ms: 1900, reasons: [reason('latency', 'degraded', 1900, 1000, 'p95 1.9 s, over 1.0 s', { what: 'p95' })] } : {}),
      }));
      if (k) edges.push(edge(at, ids[k < 3 ? 0 : k - 2], id, (i * 3 + k) % 17 === 5 ? 'ghost' : 'ok', 3 + k, { reason: ['', 'apply the rules', 'do the slow work', 'keep partners in step', 'show the result', 'tell people', 'hand over the data', 'keep the trace'][k], ...(dark ? { health: 'unknown', errorsUnknown: true } : {}) }));
    });
    const store = `${name}-db`;
    if (onLedger) edges.push(edge(at, ids[0], 'ledger-db', 'ok', 20, { health: 'failing', errorRate: 0.14, reason: name === 'refunds' ? 'give the money back' : 'pay the seller', reasons: [reason('errors', 'failing', 0.14, 0.05, '14% errors, over 5.0%', { via: 'ledger-db' })] }));
    else {
      nodes.push(node(at, store, { kind: 'database', tech: 'postgresql', requestRate: 12, labels: { team }, ...(dark ? { visibility: 'partial', health: 'unknown', errorsUnknown: true } : {}) }));
      edges.push(edge(at, ids[1], store, 'ok', 12, { reason: 'keep the records', ...(dark ? { health: 'unknown', errorsUnknown: true } : {}) }));
    }
  });
  const changes = [
    { id: 'm1', at: at(6 * 60), type: 'node.health', subject: 'ledger-db', from: 'healthy', to: 'failing', message: 'ledger-db is failing' },
    { id: 'm2', at: at(52 * 60), type: 'node.health', subject: 'sign-in-api', from: 'healthy', to: 'failing', message: 'sign-in-api is failing' },
  ];
  return { snapshot: snapshot(at, { nodes, edges }), changes };
}

export const SCENES = { well, failing: oneFailing, blind: mostlyBlind, 'no-journeys': noJourneys, many: fortyJourneys };
export type LevelScene = keyof typeof SCENES;
