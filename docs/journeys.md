# Journeys and filters

A whole map answers "who talks to whom". During an incident or a review, people ask a narrower question: *what
does checkout go through, and why is it red?* teia can show one journey, or any slice of the map, on its own:

- the services that take part in it are drawn inside a **frame**;
- whatever lies outside the frame is drawn as a **port** at its edge.

![The checkout journey in its frame: its services, with its datastores, queue and gateways in the lane on the right, and a port where it leaves to browse](assets/screenshots/teia-journey.png)

## Telling teia which journeys a service takes part in

Nothing needs adding if your services already carry one of these labels. teia uses the first one it finds:

| Label | Where it comes from |
|---|---|
| `journey` | teia's own label |
| `app.kubernetes.io/part-of` | Kubernetes' recommended label: "the name of a higher level application this one is part of" |
| `system` | Backstage's system |

To use another label, set it with the panel's **Journey label** option or `?journeyKey=` on teia's page.

A service on several journeys lists them, separated by commas:

```yaml
# Docker Compose (add these labels to your existing services)
services:
  orders:
    labels:
      journey: checkout
  web:
    labels:
      journey: "checkout,browse"
```

```yaml
# Kubernetes (pod template labels)
metadata:
  labels:
    app.kubernetes.io/part-of: checkout
```

Datastores, queues and third parties need no label: they join the journeys whose services call them.

teia follows the calls of **services**. A workload is one when a label, an annotation, a flows file or a trace says so,
or when its traffic shows it: it calls something, or it answers HTTP or gRPC and reports that itself. If teia gets one
wrong, name its kind with the pod annotation `teia.nilum.io/kind` or the container label `teia.kind`.

Kubernetes label values cannot contain commas; structured metadata belongs in an
[annotation](https://kubernetes.io/docs/concepts/overview/working-with-objects/annotations/). For multiple
memberships, put a JSON array on the **pod template**, alongside any existing labels:

```yaml
spec:
  template:
    metadata:
      labels:
        app.kubernetes.io/part-of: checkout
      annotations:
        teia.nilum.io/journeys: '["checkout", "browse"]'
```

The annotation augments the detected journey label; it does not erase it. Names are trimmed, lowercased and
deduplicated. At most 64 names, 128 bytes each, fit in an annotation of at most 8192 bytes. Empty names,
commas, colons, equals signs and control characters are rejected. An invalid annotation produces a finding
without dropping the workload or its legacy label. The newest non-terminating pod supplies workload metadata,
including during rollouts. An explicitly chosen unrelated **Journey label** uses that label instead.

An unlabelled service can be included when reached **downstream** from a member, within the expansion limit.
An unlabelled upstream caller remains a boundary port; leaving it unlabelled does not make it a member of every
journey it calls.

## How a journey is built

1. **Members** are the nodes whose journey label or explicit annotation holds the value.
2. From them, teia follows calls **downstream**:
   - datastores, caches, queues and externals are included, but never walked past, so a shared database's other
     clients do not join the journey;
   - a service labelled with **another** journey is where this one leaves;
   - unlabelled services are followed up to two hops past the last member;
   - a scope contains at most 200 nodes, including explicit members. Nodes and outgoing targets are processed
     in stable ID order. A depth or size limit sets `truncated: true`; boundary connections remain visible.
3. The **headline** is the journey's worst health and the reason that most likely causes it. It shows on the bar
   above the map, for example `orders → payments · 4.1% errors`. When a reason only passes on a dependency's
   problem, the reason it points at wins, and a line wins over a node.
4. A journey is **healthy** only when teia sees, first-hand and with its errors measured, the services it starts at:
   those nothing inside it calls, or that something outside it calls. Otherwise its health is unknown and the bar
   says **cannot tell**, whatever its dependencies report. When only later parts are out of sight, the bar says
   **no problem in sight** and how many. A problem teia does see always shows.

## The frame and its ports

Inside the frame, the journey reads left to right:

- the services the outside calls into start it;
- its datastores, queues and third parties end it, in one lane;
- the frame's header gives its name, its health and what enters it (traffic, p95 and errors).

The header counts **entry calls**, including fan-out from entry services; it does not count unique user
transactions. Its health is the worst health in the scope, including dependencies, while its traffic/errors
describe entry edges. Successful entry calls can coexist with an unhealthy downstream dependency.

Errors use only measured traffic as their denominator: 100 req/s at 50% errors plus 900 req/s with unknown
errors reads **50% errors, 10% covered**, never an unqualified 5%. All-unknown inputs remain unknown.
Latency combines available entry-edge percentiles using measured traffic weights. Multiple inputs carry
`≈ p95` / **p95 approximation** and a coverage qualifier in the details; this is neither a percentile of the
combined distribution nor end-to-end journey latency. Zero-rate samples cannot contribute a traffic weight.
Prometheus presets aggregate compatible histogram buckets before quantiles; later merges of different mapped
series or node/group summaries have only percentiles available and are marked approximate.

The button with the time (`live · 4s ago`, or `current state` and `query data` in Grafana) distinguishes current
state from query data, and opens the full sentence. Collection time, source lookback and original
observation time are separate; unavailable timestamps stay unknown. The Grafana picker does not turn Teia's
current snapshot into history. See the [frame/time contract](../plugins/grafana/README.md#time-and-evidence-contract).

Everything outside the frame becomes a port, a small chip beyond its edge:

| Port | Side | What it is |
|---|---|---|
| **Caller** | left | a service outside calling into the journey |
| **Exit** | right | where the journey leaves to, one chip per journey it reaches (`↗ browse · 2`) |
| **Tenant** | right, beside the datastore | another client of a datastore, queue or third party in the journey: its traffic counts in their health |

Each port carries the traffic and the health of the calls it stands for. Its line runs straight into the frame
when nothing is in the way, and along the frame's top or bottom edge otherwise, so it never crosses a card. Past
eight ports on a side (five in a Grafana panel), the quietest fold into one "+N more" chip. Click a port to see who
is outside, open their journey, or find them on the whole map.

## Filters

While anything is filtered, the row under the header names each filter, with a button to remove it and **Clear all**,
and says how much of the map is left (`9 of 16 components`) and the worst problem in it. With nothing filtered the
same row offers the journeys that fit; the others are counted and are in **Filter**. On a phone they all are.

Journeys are one kind of filter. The **Filter** button (key `J`) opens every way the map can be narrowed, with how
many components hold each value and the worst health among them:

- journeys;
- every label your services share: `k8s.namespace`, `team`, `tier`, `compose.project`…;
- health, kind of component and technology;
- the communication itself: declared and seen, not declared, declared but not seen;
- which signal saw it: traces, metrics, logs, inventory.

![The Filter panel: journeys, compose project, namespace, system, team and tier labels, health, kind of component and technology, each value with its count and health; the map behind keeps only the degraded components](assets/screenshots/teia-filters.png)

Values of one filter add up (namespace `shop` **or** `billing`); different filters narrow each other (namespace
`shop` **and** failing). Each filter in use shows as a chip on the bar, removed with ✕. Any filtered view gets a
frame and ports like a journey's, and keeps its own layout when you move cards.

With no filter in use, the bar lists the journeys with their health, one click away.

The search box narrows too: type and press **Isolate** (`Shift+Enter`).

| Search | What it shows |
|---|---|
| `checkout` | the journey checkout |
| `team=payments` (or `team:payments`) | the components labelled `team=payments` |
| `orders` | orders and everything it depends on |
| `from:orders` | the same, written out |

## Sharing a view

On the standalone page, the filters go in the address bar, so a view is a link:

- `?journey=checkout,browse` shows both journeys;
- `?filter=k8s.namespace:shop,health:failing` keeps what both say;
- `?journeyKey=team` names journeys after the `team` label;
- `?seam=50` opens [Declared vs seen](investigation.md#declared-vs-seen) with the seam in the middle.

[Journeys in words](answer.md) lists every journey with its state. Each opens its own page, which links to these views; a map filtered to one
journey links back with **This journey in words**.

In Grafana, the panel's **Journey** option takes a value or a dashboard variable such as `${journey}`. "All", or a
variable left unresolved, shows the whole map. The lab dashboard has a Journey variable.
Selections made on the panel itself are remembered locally per dashboard/panel; they do not automatically update
the dashboard variable or make every filter shareable. A dashboard link can explicitly set `var-journey=checkout`.

## API contract

`GET /api/v1/journeys` and the `journeys` property of the snapshot and graph expose the same version 1 contract:

```json
{
  "version": 1,
  "mode": "ownership",
  "key": "journey",
  "maxDepth": 2,
  "maxNodes": 200,
  "scopes": [{
    "name": "checkout",
    "key": "journey",
    "roles": {"orders": "member", "db": "dependency"},
    "entryPoints": ["orders"],
    "entryEdges": ["web->orders"],
    "boundaryPorts": [{"kind": "caller", "edgeId": "web->orders", "from": "web", "to": "orders"}],
    "health": "unknown",
    "truncated": false
  }]
}
```

Entry points are included services without an incoming connection, plus non-resource nodes reached from
outside. A cycle with no outside caller has no invented entry point. `entryEdges` follows the entry-call rule
above; declared connections may be included but do not create measured traffic. `boundaryPorts` lists each
crossing connection before visual folding. `roles`, rather than an upstream reachability guess, defines membership.
The example is illustrative: all referenced nodes and connections must exist in the accompanying snapshot.

The engine computes the default scope once per discovery round. Grafana node rows carry explicit memberships
in the JSON `journeys` column and the complete JSON `journeyContract` on the first node row. The panel preserves
that contract when all referenced nodes and connections are present. Generic Node Graph frames, old servers,
custom label filters and `from:node` exploration use the compatible local fallback; they do not gain trace
correlation. `GET /api/v1/journeys?key=team` computes a custom label contract for API consumers.

The shared [acceptance fixture](../internal/journey/testdata/shared.json) is consumed by Go and Grafana tests.
It covers a shared frontend, two journeys, a shared database, unlabelled upstream and downstream services,
cycles, the expansion boundary and missing telemetry. A closed cycle with no entry and the 200-node cap have
additional Go tests.

## Slices follow the calls

A label journey follows **ownership**: `orders` belongs to checkout, so every call it makes joins checkout's frame,
even calls it only makes for another journey. When the telemetry itself says which journey (or tenant) each call
belongs to, a **slice** shows only those calls:

```yaml
sources:
  tempo:
    - url: http://tempo:3200
      dimensions:              # dimension: span attribute
        journey: business.journey
        tenant: business.tenant
  queries:
    - url: http://prometheus:9090
      query: sum by (source, target, journey, tenant) (rate(app_calls_total[$window]))
      errors: sum by (source, target, journey, tenant) (rate(app_calls_total{status="error"}[$window]))
      latency: histogram_quantile(0.95, sum by (source, target, journey, tenant, le) (rate(app_call_duration_seconds_bucket[$window])))
      from: source
      to: target
      dimensions:              # dimension: series label
        journey: journey
        tenant: tenant
```

- A trace span without the attribute inherits it from its closest ancestor in the same trace, so a database call
  made while serving a notification belongs to the notification, whatever service makes it.
- Each combination of values becomes a slice of the edge. Query slices carry their own rate, error share and p95;
  trace slices carry a sample count and sampled p50/p95, with no rate or errors. The edge itself remains the total
  of every call, and its details list the values seen on it.
- `?slice=journey:checkout` (or `journey:checkout,tenant:acme`) on teia's page, or on `/api/v1/snapshot`, `graph`,
  `journeys`, `findings`, `coverage`, `operations`, `stream`, the Grafana frames and the flow matrix, rebuilds
  the round from the selected calls only. Nodes no selected call touches disappear, including ports; health,
  journeys and findings are judged on those calls. Exporter readings on nodes (memory, connections) stay node-wide.
- Declared flows are not per journey: a selected call keeps its declaration, but a flow only declared (or made by
  other journeys) between two services the slice reaches is left out rather than shown as stale.
- Several matching slices (every tenant of one journey) add their rates; their p95s are weighted by traffic and
  marked approximate, never summed. Errors use only measured traffic.
- A source that cannot split by every selected dimension (a mesh preset, a query without `dimensions`) is left out
  and listed in `slice.excluded`, rather than mixing global numbers into the selection.
- A selection no call carried gives an **empty** snapshot with `slice.matched: false`, never the whole map.
- `GET /api/v1/dimensions` lists the values seen. The bar above the map offers them under **Calls of**; the chip
  says "metrics of these calls only", and ✕ returns to the whole map.

Slices are a filter, not access control: anyone who can read the whole snapshot can read every slice. They follow
the attributes your telemetry carries; a sampled trace source only knows the journeys of the traces it sampled.
In Grafana, the panel's **Calls of** buttons set a dashboard variable its queries pass as `?slice=` (see the
[panel README](../plugins/grafana/README.md#feeding-it)); the frames carry the slice they hold, so the panel labels
sliced data even where no variable is set up.

## Separate operation mode

A label journey follows **ownership**, not single requests: a service shared by two journeys brings all of its calls.
The rules above keep that in check, and the ports show where the journey touches the rest.

The separate [sampled operation mode](operations.md) uses explicit normalized entry attributes and parent/span
relationships from Tempo. Its `mode: "operation"` contract preserves trace IDs, individual calls, sample root
durations, outcomes, original timestamps and detected gaps. Checkout and browse can share `web` and a database
without merging their intermediate calls. Labels, global health and global traffic measurements do not supply
operation attribution or operation measurements.

The mode reports sampled roots and incomplete traces; sampling coverage and total traffic remain unknown.
In a slice, an operation keeps the sampled traces whose entry carried the selection and, in them, the calls
that did; an operation shown on the map stays open when the slice changes, and says when the slice did not
sample it.
The shared [operation acceptance fixture](../internal/journey/testdata/operation-contract.json) verifies
separate checkout/browse calls, an incomplete checkout trace and an orphan that ownership cannot attribute.
Declared journey documents, journey-specific notifications and operation metric aggregation remain separate
extensions.
