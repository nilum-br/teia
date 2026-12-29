// Small builders for snapshots, so a fixture reads as a list of components and
// calls. Every name is invented or comes from teia's lab.
import type { TeiaEdge, TeiaEvidence, TeiaNode, TeiaReason, TeiaSnapshot, TeiaSource } from '../../../plugins/grafana/src/teia/teia-ui';

export type Clock = (secondsAgo: number) => string;
export const clockAt = (now: number): Clock => secondsAgo => new Date(now - secondsAgo * 1000).toISOString();

const SOURCES: Record<string, { type: string; signal: string; window: number; age: number }> = {
  tempo: { type: 'tempo', signal: 'traces', window: 300, age: 9 },
  prometheus: { type: 'prometheus', signal: 'traces', window: 120, age: 14 },
  'loki/access-logs': { type: 'query', signal: 'logs', window: 120, age: 11 },
  'orders-db explorer': { type: 'postgres', signal: 'database', window: 0, age: 3 },
  kubernetes: { type: 'kubernetes', signal: 'inventory', window: 0, age: 4 },
  declared: { type: 'declared', signal: 'declared', window: 0, age: 4 },
};
export type SourceName = keyof typeof SOURCES & string;

export function evidence(at: Clock, source: SourceName, metrics: string[] = []): TeiaEvidence {
  const s = SOURCES[source];
  return {
    source, signal: s.signal, collectedAt: at(3), metrics, windowSeconds: s.window,
    ...(metrics.length ? { evaluatedAt: at(4), oldestSampleAt: at(s.age) } : {}),
  };
}

export function node(at: Clock, id: string, extra: Partial<TeiaNode> = {}): TeiaNode {
  const kind = extra.kind ?? 'service';
  const seen = extra.visibility ?? 'full';
  const sources = extra.sources ?? (kind === 'external' ? ['prometheus'] : seen === 'none' ? ['kubernetes'] : ['prometheus', 'kubernetes']);
  return {
    id, kind, visibility: seen, health: 'healthy', sources, errorRate: 0,
    evidence: sources.map(s => evidence(at, s, s === 'kubernetes' || s === 'declared' ? [] : ['requestRate', 'errorRate', 'latency'])),
    ...extra,
    labels: { ...(seen === 'full' && kind === 'service' ? { 'teia.signal.traces': 'true' } : {}), ...extra.labels },
  };
}

type EdgeExtra = Partial<Omit<TeiaEdge, 'from' | 'to'>>;
/** `ok` is declared and seen, `ghost` seen but not declared, `stale` declared but not seen. */
export function edge(at: Clock, from: string, to: string, state: TeiaEdge['state'], requestRate = 0, extra: EdgeExtra = {}): TeiaEdge {
  const observed = state !== 'stale', declared = state !== 'ghost';
  const sources = [...(observed ? ['prometheus'] : []), ...(declared ? ['declared'] : [])];
  return {
    from, to, state, declared, observed, health: observed ? 'healthy' : 'unknown', requestRate, errorRate: 0, protocol: 'http',
    signals: observed ? ['traces'] : [], sources,
    evidence: sources.map(s => evidence(at, s, s === 'declared' ? [] : ['topology', 'requestRate', 'errorRate', 'latency'])),
    ...extra,
  };
}

export const reason = (cause: TeiaReason['cause'], health: TeiaReason['health'], value: number, limit: number, summary: string, extra: Partial<TeiaReason> = {}): TeiaReason =>
  ({ cause, health, value, limit, summary, ...extra });

export function sourceStates(at: Clock, names: SourceName[], nodes: number, edges: number): TeiaSource[] {
  return names.map(name => ({
    name, type: SOURCES[name].type, state: 'ok', lastSuccessAt: at(3),
    nodes: name === 'orders-db explorer' ? 1 : nodes, edges: name === 'kubernetes' ? 0 : name === 'orders-db explorer' ? 3 : edges,
  }));
}

export function snapshot(at: Clock, parts: Pick<TeiaSnapshot, 'nodes' | 'edges'> & Partial<TeiaSnapshot>): TeiaSnapshot {
  const { nodes, edges } = parts;
  const share = (n: number, of: number) => of ? n / of : 0;
  return {
    round: 214, generatedAt: at(4), observedAt: at(9), timeMode: 'current', findings: [], changes: [],
    sources: sourceStates(at, ['prometheus', 'loki/access-logs', 'kubernetes', 'declared'], nodes.length, edges.length),
    coverage: {
      nodes: nodes.length, edges: edges.length, visibility: share(nodes.filter(n => n.visibility === 'full').length, nodes.length),
      declared: share(edges.filter(e => e.declared).length, edges.length), observed: share(edges.filter(e => e.observed).length, edges.length),
    },
    ...parts,
  };
}
