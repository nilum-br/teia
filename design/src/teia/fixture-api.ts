// Answers the component's own requests from fixtures, so a screen in page mode
// behaves as it does against teia: live rounds, history, a lost connection.
// Nothing leaves the browser: only addresses under BASE are answered here, and
// everything else goes to the browser's own fetch and EventSource.
import type { TeiaSnapshot } from '../../../plugins/grafana/src/teia/teia-ui';

export type Connection = 'live' | 'lost' | 'never';
export type Served = {
  /** Called for every round, so ages stay true while the gallery is open. */
  snapshot: (slice?: string) => TeiaSnapshot;
  /** Stored rounds, by id. Without them, history is off. */
  history?: Record<string, TeiaSnapshot>;
  clusters?: string[];
  connection: Connection;
};

const BASE = '/teia-design-fixture/';
const ROUND_MS = 15_000;
const served = new Map<string, Served>();
let installed = false;

const answer = (body: unknown) => new Response(JSON.stringify(body), { headers: { 'Content-Type': 'application/json' } });
const fixtureOf = (address: string) => {
  const { pathname, searchParams } = new URL(address, location.href);
  if (!pathname.startsWith(BASE)) return undefined;
  const [id, ...path] = pathname.slice(BASE.length).split('/');
  const fixture = served.get(id);
  return { fixture, path: path.join('/'), slice: searchParams.get('slice') ?? undefined };
};

function respond(fixture: Served | undefined, path: string, slice?: string): Response {
  if (!fixture || fixture.connection === 'never') throw new TypeError('Failed to fetch');
  const stored = Object.entries(fixture.history ?? {}).map(([id, s]) => ({ id, generatedAt: s.generatedAt, nodes: s.nodes.length, edges: s.edges.length }));
  const replayed = fixture.history?.[path.replace(/^history\//, '')];
  if (replayed) return answer(replayed);
  switch (path) {
    case 'snapshot': return answer(fixture.snapshot(slice));
    case 'clusters': return fixture.clusters ? answer({ clusters: fixture.clusters.map(name => ({ name })) }) : new Response('', { status: 404 });
    case 'changes': return answer(fixture.snapshot().changes ?? []);
    case 'history': return answer({ enabled: stored.length > 0, snapshots: stored, retentionSeconds: 604_800 });
    default: return new Response('', { status: 404 });
  }
}

/** A stream that opens and sends rounds, or one that keeps failing to connect. */
class FixtureStream extends EventTarget {
  readyState: number = EventSource.CONNECTING;
  onopen: (() => void) | null = null;
  onerror: (() => void) | null = null;
  #timer: ReturnType<typeof setTimeout> | undefined;
  constructor(fixture: Served | undefined) {
    super();
    if (fixture?.connection !== 'live') { this.#timer = setTimeout(() => this.onerror?.(), 0); return; }
    this.#timer = setTimeout(() => {
      this.readyState = EventSource.OPEN;
      this.onopen?.();
      this.#timer = setInterval(() => this.dispatchEvent(new MessageEvent('snapshot', { data: JSON.stringify(fixture.snapshot()) })), ROUND_MS);
    }, 0);
  }
  close() { clearTimeout(this.#timer); clearInterval(this.#timer); this.readyState = EventSource.CLOSED; }
}

function install() {
  if (installed) return;
  installed = true;
  const { fetch: browserFetch, EventSource: BrowserEventSource } = window;
  window.fetch = async (input, init) => {
    const hit = fixtureOf(input instanceof Request ? input.url : String(input));
    return hit ? respond(hit.fixture, hit.path, hit.slice) : browserFetch(input, init);
  };
  window.EventSource = new Proxy(BrowserEventSource, {
    construct(target, args: [string | URL, EventSourceInit?]) {
      const hit = fixtureOf(String(args[0]));
      return hit ? new FixtureStream(hit.fixture) : new target(...args);
    },
  });
}

/** Serves a fixture; `api` is what the component is mounted with. */
export function serve(id: string, fixture: Served): { api: string; stop: () => void } {
  install();
  served.set(id, fixture);
  return { api: `${BASE}${id}/`, stop: () => { if (served.get(id) === fixture) served.delete(id); } };
}
