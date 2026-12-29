// Reads a snapshot into what the first two levels say: a state per journey,
// the words for it, and what teia does not know. Everything comes from fields
// a snapshot, its recent changes or a stored round have today; what they do
// not have (customers, revenue, a journey's owner) is not invented here.
//
// No imports but types: internal/api/design-levels.test.mjs runs it under node.
import type { TeiaChange, TeiaEdge, TeiaFinding, TeiaNode, TeiaReason, TeiaSnapshot } from '../../../plugins/grafana/src/teia/teia-ui';

type Scope = { roles: Map<string, 'member' | 'dependency'> };
/** The parts of the component's own core that say which components a journey has and why it is red. */
export type Core = {
  journeyNames(snapshot: TeiaSnapshot, key?: string): string[];
  journeyOf(snapshot: TeiaSnapshot, spec: string, options: { key: string }): Scope;
  scopeStats(snapshot: TeiaSnapshot, scope: Scope): { requestRate?: number; errorRate?: number; errorsUnknown?: boolean };
  journeyWhy(snapshot: TeiaSnapshot, scope: Scope): { subject: string; reason: TeiaReason | null };
};

/**
 * `working` needs every part seen first-hand. With a blind part it is `partly`,
 * and when teia cannot see how the journey is entered, it is `unknown`. The
 * map's own journey health calls all three "healthy" once one part is.
 */
export type State = 'failing' | 'degraded' | 'unknown' | 'partly' | 'working';
export const ORDER: State[] = ['failing', 'degraded', 'unknown', 'partly', 'working'];
export const STATE_WORD: Record<State, string> = { failing: 'Failing', degraded: 'Degraded', unknown: 'Cannot tell', partly: 'No problem in sight', working: 'Working' };

export type Part = {
  id: string; kind: string; team?: string; depth: number;
  sight: 'seen' | 'blind' | 'declared' | 'outside'; health: TeiaNode['health']; reason?: TeiaReason;
};
export type Step = { from: string; to: string; purpose?: string; errorRate?: number; health: TeiaEdge['health'] };
export type Journey = {
  name: string; state: State; parts: Part[]; links: TeiaEdge[];
  /** Where the trail ends, in the component's own judgement. Not a proven root cause. */
  cause?: { part: string; id: string; reason: TeiaReason; team?: string; since?: string };
  trail: Step[]; purposes: Step[]; teams: string[]; blind: Part[]; inside: number;
  undeclared: TeiaEdge[]; silent: TeiaEdge[];
  /** Share of the calls coming in that fail: what whoever uses the journey feels. Undefined when nobody measures it, 'some' when several ways in cannot be added up. */
  incoming?: number | 'some';
};
export type Ask = { kind: 'trouble' | 'sight' | 'source' | 'drift' | 'owner' | 'journeys'; who?: string; what: string; why: string };
export type Reading = {
  journeys: Journey[]; declared: boolean; parts: number; inside: number; blind: TeiaNode[]; noTeam: TeiaNode[];
  /** Without journeys: what each place where calls come in reaches. */
  ways: Journey[]; labels: string[];
  outside: number; undeclared: TeiaEdge[]; sourcesDown: string[]; asks: Ask[]; since?: Difference; at: string;
};
export type Difference = { at: string; lines: string[] };

const RANK = { failing: 3, degraded: 2, healthy: 1, unknown: 0 };
const key = (e: TeiaEdge) => `${e.from}->${e.to}`;
const teamOf = (n?: TeiaNode) => n?.labels?.team || undefined;
const isOutside = (n: TeiaNode) => n.kind === 'external';
const isStore = (n?: TeiaNode) => !!n && ['database', 'cache', 'queue', 'external'].includes(n.kind);
const sightOf = (n: TeiaNode): Part['sight'] => isOutside(n) ? 'outside' : n.visibility === 'full' ? 'seen' : n.visibility === 'none' ? 'declared' : 'blind';

/** Steps from the entry, so a strand reads in the order calls reach its parts. */
function depths(entries: string[], links: TeiaEdge[]) {
  const depth = new Map(entries.map(id => [id, 0]));
  const queue = [...entries];
  for (const id of queue) for (const e of links) if (e.from === id && !depth.has(e.to)) { depth.set(e.to, (depth.get(id) ?? 0) + 1); queue.push(e.to); }
  return depth;
}

/** The calls from the way in to the trouble, through calls in trouble where there are any. */
function trailTo(target: string, entries: string[], links: TeiaEdge[]): Step[] {
  const back = new Map<string, TeiaEdge | null>(entries.map(id => [id, null]));
  const queue = [...entries], sorted = [...links].sort((a, b) => RANK[b.health] - RANK[a.health]);
  for (const id of queue) for (const e of sorted) if (e.from === id && !back.has(e.to)) { back.set(e.to, e); queue.push(e.to); }
  const steps: Step[] = [];
  for (let e = back.get(target); e; e = back.get(e.from)) steps.unshift(stepOf(e));
  return steps;
}
const stepOf = (e: TeiaEdge): Step => ({ from: e.from, to: e.to, purpose: e.reason, errorRate: e.errorsUnknown ? undefined : e.errorRate, health: e.health });

function readJourney(core: Core, snap: TeiaSnapshot, changes: TeiaChange[], name: string, label: string): Journey {
  const scope = core.journeyOf(snap, name, { key: label }), { roles } = scope, into = core.scopeStats(snap, scope);
  const nodes = snap.nodes.filter(n => roles.has(n.id)), byId = new Map(snap.nodes.map(n => [n.id, n]));
  const links = snap.edges.filter(e => roles.has(e.from) && roles.has(e.to));
  const called = new Set(snap.edges.map(e => e.to));
  const entered = new Set(snap.edges.filter(e => roles.has(e.to) && !roles.has(e.from) && !isStore(byId.get(e.to))).map(e => e.to));
  const entries = nodes.filter(n => n.kind === 'service' && (!called.has(n.id) || entered.has(n.id)));
  const depth = depths(entries.map(n => n.id), links), last = Math.max(0, ...depth.values()) + 1;
  const parts = nodes.map((n): Part => ({
    id: n.id, kind: n.kind, team: teamOf(n), depth: depth.get(n.id) ?? last, sight: sightOf(n), health: n.health, reason: n.reasons?.[0],
  })).sort((a, b) => a.depth - b.depth || RANK[b.health] - RANK[a.health] || Number(isStore(byId.get(a.id))) - Number(isStore(byId.get(b.id))) || (a.id < b.id ? -1 : 1));

  const worst = Math.max(0, ...nodes.map(n => RANK[n.health]), ...links.map(e => RANK[e.health]));
  const blind = parts.filter(p => p.sight === 'blind' || p.sight === 'declared');
  const known = (n: TeiaNode) => n.visibility === 'full' && n.health === 'healthy' && !n.errorsUnknown;
  const state: State = worst === 3 ? 'failing' : worst === 2 ? 'degraded'
    : !entries.length || !entries.every(known) ? 'unknown'
    : blind.length || nodes.some(n => !isOutside(n) && !known(n)) ? 'partly' : 'working';

  // Nobody on the map calls the first service, so its own failures are the ones felt outside.
  const own = entries.filter(n => !called.has(n.id) && n.errorRate && !n.errorsUnknown && n.trafficDirection !== 'outgoing');
  const incoming = own.length ? entries.length === 1 ? own[0].errorRate : 'some' : into.errorsUnknown || !into.requestRate ? undefined : into.errorRate;

  const why = core.journeyWhy(snap, scope);
  let cause: Journey['cause'];
  if (why.reason && worst > 1) {
    const [from, to] = why.subject.split('->');
    // The dependency a reason names, when it is a part of the map, is where the trail goes on.
    const part = why.reason.via && byId.has(why.reason.via) && why.reason.cause !== 'locks' ? why.reason.via : to ?? from;
    const own = byId.get(part)?.reasons?.[0];
    const since = changes.filter(c => (c.subject === part || c.subject === why.subject) && c.type.endsWith('.health') && RANK[c.to as TeiaNode['health']] === worst).map(c => c.at).sort((a, b) => a.localeCompare(b)).at(-1);
    cause = { part, id: part, reason: own ?? why.reason, team: teamOf(byId.get(part)), since };
  }
  return {
    name, state, parts, links, cause, blind, incoming, inside: parts.filter(p => p.sight !== 'outside').length,
    trail: cause ? trailTo(cause.part, entries.map(n => n.id), links) : [],
    purposes: worst > 1 ? links.filter(e => RANK[e.health] === worst && e.reason).map(stepOf) : [],
    teams: [...new Set(parts.filter(p => p.sight !== 'outside' && roles.get(p.id) === 'member').map(p => p.team).filter(t => t !== undefined))],
    undeclared: links.filter(e => e.state === 'ghost'),
    silent: links.filter(e => e.state === 'stale' && byId.get(e.from)?.visibility === 'full'),
  };
}

export function read(core: Core, snap: TeiaSnapshot, { changes = [], before, label = 'journey' }: { changes?: TeiaChange[]; before?: TeiaSnapshot; label?: string } = {}): Reading {
  const names = core.journeyNames(snap, label);
  const journeys = names.map(n => readJourney(core, snap, changes, n, label))
    .sort((a, b) => ORDER.indexOf(a.state) - ORDER.indexOf(b.state) || (a.name < b.name ? -1 : 1));
  const inside = snap.nodes.filter(n => !isOutside(n));
  const reading: Reading = {
    journeys, declared: names.length > 0, parts: snap.nodes.length, inside: inside.length, blind: inside.filter(n => n.visibility !== 'full'),
    noTeam: inside.filter(n => !teamOf(n)), undeclared: snap.edges.filter(e => e.state === 'ghost'),
    ways: names.length ? [] : waysIn(core, snap, changes), labels: names.length ? [] : sharedLabels(snap), outside: snap.nodes.length - inside.length,
    sourcesDown: snap.sources.filter(s => s.state === 'error').map(s => s.name), asks: [], at: snap.generatedAt,
  };
  reading.asks = asksOf(reading, snap);
  if (before) reading.since = difference(core, snap, before, label);
  return reading;
}

/** Every service nobody calls, with what it reaches: the only journeys teia can guess at. */
function waysIn(core: Core, snap: TeiaSnapshot, changes: TeiaChange[]): Journey[] {
  const called = new Set(snap.edges.map(e => e.to)), calls = new Set(snap.edges.map(e => e.from));
  return snap.nodes.filter(n => n.kind === 'service' && !called.has(n.id) && calls.has(n.id)).map(n => ({ ...readJourney(core, snap, changes, `from:${n.id}`, 'journey'), name: n.id }));
}

/** Labels at least two services carry, which could name journeys until there is a better one (?journeyKey= today). */
function sharedLabels(snap: TeiaSnapshot): string[] {
  const uses = new Map<string, number>();
  for (const n of snap.nodes) if (n.kind === 'service') for (const [k, v] of Object.entries(n.labels ?? {})) if (v && !k.startsWith('teia.')) uses.set(k, (uses.get(k) ?? 0) + 1);
  return [...uses].filter(([, n]) => n > 1).map(([k]) => k);
}

// ---- words

export const count = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
export const list = (items: string[], most = 3) => {
  const shown = items.slice(0, items.length > most ? most - 1 : most), rest = items.length - shown.length;
  const all = rest ? [...shown, `${rest} more`] : shown;
  return all.length < 2 ? all.join('') : `${all.slice(0, -1).join(', ')} and ${all.at(-1)}`;
};
export const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
const percent = (share: number) => `${share * 100 < 10 ? Math.round(share * 1000) / 10 : Math.round(share * 100)}%`;
const time = (ms: number) => ms >= 1000 ? `${Math.round(ms / 100) / 10} s` : `${Math.round(ms)} ms`;

/** A reason without its jargon. The number stays the same one the map shows. */
export function plain(r: TeiaReason): string {
  switch (r.cause) {
    case 'errors': return `${percent(r.value)} of calls fail`;
    case 'latency': return `1 call in 20 takes ${time(r.value)} or longer`;
    case 'saturation': return `${percent(r.value)} of ${(r.what ?? 'capacity').replace(/ used$/, '')} in use`;
    case 'backlog': return `${Math.round(r.value).toLocaleString('en-US')} messages waiting`;
    default: return r.summary;
  }
}

/** What a failing call is for, in the words of the flows file that declares it. */
export function purpose(j: Journey): string | undefined {
  const step = j.purposes.find(p => p.to === j.cause?.part) ?? j.purposes[0];
  return step?.purpose;
}

/** What whoever calls the journey feels, before any cause. */
export function felt(j: Journey): string | undefined {
  if (!j.cause) return undefined;
  if (j.incoming === undefined) return 'Nobody measures how many calls coming in fail.';
  if (j.incoming === 'some') return 'Some of the calls coming in fail.';
  if (!j.incoming && j.cause.reason.cause === 'latency') return undefined;
  return j.incoming ? `${percent(j.incoming)} of the calls coming in fail.` : 'No failed call coming in was measured: the trouble is inside.';
}

/** A team whose own parts are fine can still depend on trouble. That is not the team failing. */
export const borrowed = (j: Journey) => !!j.cause && j.cause.team !== j.name && !j.parts.some(p => p.team === j.name && (p.health === 'failing' || p.health === 'degraded'));

export function sentence(j: Journey): string {
  if (j.cause) return `${j.cause.part}: ${plain(j.cause.reason)}.`;
  if (j.state === 'unknown') return j.blind.length === j.inside ? `teia ${j.inside === 1 ? 'does not see its only part' : `sees none of its ${j.inside} parts`} first-hand, so nobody can say whether it works.` : `teia cannot measure how it is entered, so nobody can say whether it works.`;
  if (j.state === 'partly') return `Nothing wrong in the parts teia sees, ${j.inside - j.blind.length} of ${j.inside}. It cannot see ${list(j.blind.map(p => p.id))}.`;
  return `${j.inside === 1 ? 'Its one part is' : j.inside === 2 ? 'Both parts are' : `All ${j.inside} parts are`} seen first-hand and healthy.`;
}

const NUMBERS = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine'];
const say = (n: number) => NUMBERS[n] ?? String(n);
const of = (r: Reading, state: State) => r.journeys.filter(j => j.state === state);

/** The first line a person reads, and the one after it. */
export function answer(r: Reading): { first: string; rest: string } {
  if (!r.declared) {
    const hit = r.ways.find(j => j.cause);
    if (hit?.cause) return { first: `${hit.cause.part} is ${hit.state}.`, rest: `${capital(plain(hit.cause.reason))}. teia does not know yet which journeys that touches: nobody has said which parts make one.` };
    return { first: 'teia sees your calls, not yet your journeys.', rest: `${count(r.inside, 'part')} found. Until somebody says which parts make a journey, teia can only show where calls come in.` };
  }
  const total = r.journeys.length, bad = [...of(r, 'failing'), ...of(r, 'degraded')], unsure = of(r, 'unknown'), partly = of(r, 'partly'), fine = of(r, 'working');
  const failing = of(r, 'failing');
  const lead = failing.length ? failing : bad;
  const verb = failing.length ? 'failing' : 'degraded';
  const first = lead.length ? lead.length <= 2 ? `${capital(list(lead.map(j => j.name)))} ${lead.length === 1 ? 'is' : 'are'} ${verb}.` : `${say(lead.length)} of ${total} journeys are ${verb}.`
    : r.blind.length * 2 > r.inside ? 'No problem in sight, which proves little.'
    : unsure.length ? unsure.length === total ? 'teia cannot tell whether your journeys work.' : `No problem in sight, but teia cannot tell for ${unsure.length <= 2 ? list(unsure.map(j => j.name)) : `${unsure.length} of ${total} journeys`}.`
    : partly.length ? partly.length === total ? 'No problem in the parts teia sees.' : 'No problem in sight.'
    : total === 1 ? `${capital(r.journeys[0].name)} is working.` : `All ${say(total).toLowerCase()} journeys are working.`;
  const rest: string[] = [], dim = r.blind.length * 2 > r.inside;
  const name = (js: Journey[]) => js.length <= 2 ? capital(list(js.map(j => j.name))) : say(js.length);
  const be = (js: Journey[], one: string, many: string) => js.length === 1 ? one : many;
  if (lead.length === 1) rest.push(felt(lead[0]) ?? '');
  if (failing.length && of(r, 'degraded').length) rest.push(`${name(of(r, 'degraded'))} ${be(of(r, 'degraded'), 'is', 'are')} degraded.`);
  if ((bad.length || dim) && unsure.length) rest.push(`teia cannot tell for ${unsure.length <= 2 ? list(unsure.map(j => j.name)) : say(unsure.length).toLowerCase()}.`);
  if (partly.length && (bad.length || unsure.length || fine.length)) rest.push(`${name(partly)} ${be(partly, 'shows', 'show')} no problem, with parts out of sight.`);
  if (fine.length && (bad.length || unsure.length || partly.length)) rest.push(fine.length > 2 ? `The other ${fine.length} work.` : `${name(fine)} ${be(fine, 'works', 'work')}.`);
  return { first, rest: rest.join(' ') };
}

/** How far teia sees. It is said on every arrival, good news or bad. */
export function sight(r: Reading): string {
  const seen = r.inside - r.blind.length;
  const down = r.sourcesDown.length ? ` ${capital(list(r.sourcesDown))} did not answer, so what ${r.sourcesDown.length === 1 ? 'it shows' : 'they show'} is missing.` : '';
  const outside = r.outside ? ` ${r.outside === 1 ? 'One third party is' : `${r.outside} third parties are`} seen only from the outside.` : '';
  return (r.blind.length ? `teia sees ${seen} of ${r.inside} parts first-hand. It cannot see inside ${list(r.blind.map(n => n.id))}.` : `teia sees all ${r.inside} parts first-hand.`) + outside + down;
}

function asksOf(r: Reading, snap: TeiaSnapshot): Ask[] {
  const asks: Ask[] = [];
  for (const name of r.sourcesDown) asks.push({ kind: 'source', what: `Get ${name} answering again`, why: 'Everything it reports is missing from this page.' });
  if (!r.declared) asks.push({ kind: 'journeys', what: 'Say which parts make a journey', why: 'One label on each service, such as journey: checkout. Databases and queues join by themselves.' });
  const causes = new Map<string, { journeys: Journey[]; cause: NonNullable<Journey['cause']> }>();
  for (const j of r.declared ? r.journeys : r.ways) if (j.cause) {
    const known = causes.get(j.cause.id);
    if (known) known.journeys.push(j); else causes.set(j.cause.id, { journeys: [j], cause: j.cause });
  }
  for (const { journeys, cause } of causes.values()) {
    asks.push({ kind: 'trouble', who: cause.team, what: cause.team ? `Ask team ${cause.team} what is being done about ${cause.part}` : `Find out who runs ${cause.part}, and what is being done`, why: `${capital(plain(cause.reason))}. It touches ${r.declared ? '' : 'what comes in through '}${list(journeys.map(j => j.name))}.` });
  }
  const findings = snap.findings.filter((f: TeiaFinding) => f.kind === 'blind-spot');
  const blind = r.blind.filter(n => n.visibility === 'partial' || findings.some(f => f.subject === n.id));
  if (blind.length) {
    const touched = r.journeys.filter(j => j.blind.some(p => blind.some(n => n.id === p.id)));
    asks.push({ kind: 'sight', what: `Decide whether teia should see ${list(blind.map(n => n.id))}`, why: touched.length ? `Until then nobody can vouch for ${list(touched.map(j => j.name))}.` : `Whatever ${blind.length === 1 ? 'it calls' : 'they call'} is missing from this page.` });
  }
  if (r.undeclared.length) {
    const [first] = r.undeclared;
    const all = !snap.edges.some(e => e.declared);
    asks.push({ kind: 'drift',       what: r.undeclared.length === 1 ? `Confirm that ${first.from} should call ${first.to}` : `Confirm ${r.undeclared.length} calls nobody declared`,
      why: all ? 'No flows file has been read. teia drafts one from what it saw.' : r.undeclared.length === 1 ? 'It happens, and no flows file says it should.' : `${list(r.undeclared.map(e => `${e.from} → ${e.to}`), 2)}. No flows file says they should happen.` });
  }
  if (r.noTeam.length) asks.push({ kind: 'owner', what: `Name a team for ${list(r.noTeam.map(n => n.id))}`, why: 'Without the team label, teia cannot say who to ask.' });
  return asks;
}

function difference(core: Core, now: TeiaSnapshot, before: TeiaSnapshot, label: string): Difference {
  const lines: string[] = [];
  const was = new Map(core.journeyNames(before, label).map(n => [n, readJourney(core, before, [], n, label)]));
  for (const name of core.journeyNames(now, label)) {
    const then = was.get(name), j = readJourney(core, now, [], name, label);
    if (!then) lines.push(`${capital(name)} is new.`);
    else if (then.state !== j.state) lines.push(`${capital(name)} went from “${STATE_WORD[then.state].toLowerCase()}” to “${STATE_WORD[j.state].toLowerCase()}”.`);
  }
  const old = new Map(before.nodes.map(n => [n.id, n])), ids = new Set(now.nodes.map(n => n.id)), calls = new Set(before.edges.map(key));
  const came = now.nodes.filter(n => !old.has(n.id)).map(n => n.id), left = before.nodes.filter(n => !ids.has(n.id)).map(n => n.id);
  const opened = now.nodes.filter(n => n.visibility === 'full' && old.has(n.id) && old.get(n.id)?.visibility !== 'full').map(n => n.id);
  const ghosts = now.edges.filter(e => e.state === 'ghost' && !calls.has(key(e)));
  if (came.length) lines.push(`New on the map: ${list(came)}.`);
  if (left.length) lines.push(`No longer on the map: ${list(left)}.`);
  if (opened.length) lines.push(`teia now sees inside ${list(opened)}.`);
  if (ghosts.length) lines.push(ghosts.length === 1 ? `A call nobody declared began: ${ghosts[0].from} to ${ghosts[0].to}.` : `${ghosts.length} calls started that nobody declared.`);
  return { at: before.generatedAt, lines };
}

/** The same answer as text, for the message people write next. */
export function asText(r: Reading, when: string): string {
  const { first, rest } = answer(r);
  return [`${first} ${rest}`.trim(), sight(r), '',
    ...r.journeys.filter(j => j.cause || j.state === 'unknown').map(j => `- ${capital(j.name)}: ${STATE_WORD[j.state].toLowerCase()}. ${felt(j) ?? ''} ${sentence(j)} ${j.cause ? `Team: ${j.cause.team ?? 'not known to teia'}.` : ''}`.replace(/ +/g, ' ').trim()),
    '', `From teia, ${when}. teia does not measure customers or revenue.`].join('\n');
}
