/* teia's answer page: which journeys work, in words (answer.html).
 *
 * Two layers, as in teia-ui.js: pure functions that read a snapshot into
 * sentences, tested under node and used by the design gallery, and mount(),
 * which draws them on teia's own page. The map component is loaded first: it
 * says which parts a journey has, and lends its tokens and its font.
 *
 * Everything said comes from fields a snapshot, its recent changes or a
 * stored round have. What they do not have (customers, revenue, a journey's
 * owner) is not made up, and what teia cannot see is never called healthy.
 */
(function (global) {
  'use strict';

  /**
   * `working` needs every part seen first-hand. With a blind part it is `partly`,
   * and when teia cannot see how the journey is entered, it is `unknown`. The
   * map's own journey health does not make that difference.
   */
  const ORDER = ['failing', 'degraded', 'unknown', 'partly', 'working'];
  const STATE_WORD = { failing: 'Failing', degraded: 'Degraded', unknown: 'Cannot tell', partly: 'No problem in sight', working: 'Working' };

  const RANK = { failing: 3, degraded: 2, healthy: 1, unknown: 0 };
  const callOf = e => `${e.from}->${e.to}`;
  const teamOf = n => n?.labels?.team || undefined;
  const isOutside = n => n.kind === 'external';
  const isStore = n => !!n && ['database', 'cache', 'queue', 'external'].includes(n.kind);
  const sightOf = n => isOutside(n) ? 'outside' : n.visibility === 'full' ? 'seen' : n.visibility === 'none' ? 'declared' : 'blind';

  /** Steps from the entry, so a strand reads in the order calls reach its parts. */
  function depths(entries, links) {
    const depth = new Map(entries.map(id => [id, 0]));
    const queue = [...entries];
    for (const id of queue) for (const e of links) if (e.from === id && !depth.has(e.to)) { depth.set(e.to, (depth.get(id) ?? 0) + 1); queue.push(e.to); }
    return depth;
  }

  /** The calls from the way in to the trouble, through calls in trouble where there are any. */
  function trailTo(target, entries, links) {
    const back = new Map(entries.map(id => [id, null]));
    const queue = [...entries], sorted = [...links].sort((a, b) => RANK[b.health] - RANK[a.health]);
    for (const id of queue) for (const e of sorted) if (e.from === id && !back.has(e.to)) { back.set(e.to, e); queue.push(e.to); }
    const steps = [];
    for (let e = back.get(target); e; e = back.get(e.from)) steps.unshift(stepOf(e));
    return steps;
  }
  const stepOf = e => ({ from: e.from, to: e.to, purpose: e.reason, errorRate: e.errorsUnknown ? undefined : e.errorRate, health: e.health });

  // spec is an object, so a name with a colon or an equals sign in it is never
  // read as a search ("team=shop").
  function readJourney(core, snap, changes, name, label, spec = { text: name, key: label, value: name }) {
    const scope = core.journeyOf(snap, spec, { key: label }), { roles } = scope, into = core.scopeStats(snap, scope);
    const nodes = snap.nodes.filter(n => roles.has(n.id)), byId = new Map(snap.nodes.map(n => [n.id, n]));
    const links = snap.edges.filter(e => roles.has(e.from) && roles.has(e.to));
    const called = new Set(snap.edges.map(e => e.to));
    const entered = new Set(snap.edges.filter(e => roles.has(e.to) && !roles.has(e.from) && !isStore(byId.get(e.to))).map(e => e.to));
    const services = nodes.filter(n => n.kind === 'service');
    const ways = services.filter(n => !called.has(n.id) || entered.has(n.id));
    // Services that only call each other have no first one: every one counts.
    const entries = ways.length ? ways : services;
    const depth = depths(entries.map(n => n.id), links), last = Math.max(0, ...depth.values()) + 1;
    const parts = nodes.map((n) => ({
      id: n.id, kind: n.kind, team: teamOf(n), depth: depth.get(n.id) ?? last, sight: sightOf(n), health: n.health, reason: n.reasons?.[0],
    })).sort((a, b) => a.depth - b.depth || RANK[b.health] - RANK[a.health] || Number(isStore(byId.get(a.id))) - Number(isStore(byId.get(b.id))) || (a.id < b.id ? -1 : 1));

    const worst = Math.max(0, ...nodes.map(n => RANK[n.health]), ...links.map(e => RANK[e.health]));
    const blind = parts.filter(p => p.sight === 'blind' || p.sight === 'declared');
    const known = n => n.visibility === 'full' && n.health === 'healthy' && !n.errorsUnknown;
    const unmeasured = parts.filter(p => p.sight === 'seen' && !known(byId.get(p.id)));
    const state = worst === 3 ? 'failing' : worst === 2 ? 'degraded'
      : !(entries.length ? entries.every(known) : nodes.length && nodes.every(n => n.health === 'healthy')) ? 'unknown'
      : blind.length || unmeasured.length || scope.truncated ? 'partly' : 'working';

    // Nobody on the map calls the first service, so its own failures are the ones felt outside.
    const own = entries.filter(n => !called.has(n.id) && n.errorRate && !n.errorsUnknown && n.trafficDirection !== 'outgoing');
    const alone = own.length > 0 && entries.length === 1;
    const incoming = own.length ? alone ? own[0].errorRate : 'some' : into.errorsUnknown || !into.requestRate ? undefined : into.errorRate;
    const measured = (alone ? own[0].errorCoverage : own.length ? 1 : into.errorCoverage) ?? 1;

    const why = core.journeyWhy(snap, scope);
    let cause;
    if (why.reason && worst > 1) {
      const [from, to] = why.subject.split('->');
      // The dependency a reason names, when it is a part of the map, is where the trail goes on.
      const part = why.reason.via && byId.has(why.reason.via) && why.reason.cause !== 'locks' ? why.reason.via : to ?? from;
      const own = byId.get(part)?.reasons?.[0];
      const since = changes.filter(c => (c.subject === part || c.subject === why.subject) && c.type.endsWith('.health') && RANK[c.to] === worst).map(c => c.at).sort((a, b) => a.localeCompare(b)).at(-1);
      cause = { part, id: part, reason: own ?? why.reason, team: teamOf(byId.get(part)), since };
    }
    return {
      name, state, parts, links, cause, blind, unmeasured, incoming, measured, cut: !!scope.truncated, inside: parts.filter(p => p.sight !== 'outside').length,
      trail: cause ? trailTo(cause.part, entries.map(n => n.id), links) : [],
      purposes: worst > 1 ? links.filter(e => RANK[e.health] === worst && e.reason).map(stepOf) : [],
      teams: [...new Set(parts.filter(p => p.sight !== 'outside' && roles.get(p.id) === 'member').map(p => p.team).filter(t => t !== undefined))],
      undeclared: links.filter(e => e.state === 'ghost'),
      silent: links.filter(e => e.state === 'stale' && byId.get(e.from)?.visibility === 'full'),
    };
  }

  function read(core, snap, { changes = [], before, label = core.journeyKeyOf(snap) } = {}) {
    const names = core.journeyNames(snap, label);
    const journeys = names.map(n => readJourney(core, snap, changes, n, label))
      .sort((a, b) => ORDER.indexOf(a.state) - ORDER.indexOf(b.state) || (a.name < b.name ? -1 : 1));
    const inside = snap.nodes.filter(n => !isOutside(n));
    const reading = {
      label, journeys, declared: names.length > 0, parts: snap.nodes.length, inside: inside.length, blind: inside.filter(n => n.visibility !== 'full'),
      noTeam: inside.filter(n => !teamOf(n)), undeclared: snap.edges.filter(e => e.state === 'ghost'),
      ways: names.length ? [] : waysIn(core, snap, changes), labels: names.length ? [] : sharedLabels(core, snap), outside: snap.nodes.length - inside.length,
      sourcesDown: snap.sources.filter(s => s.state === 'error').map(s => s.name),
      sourcesPart: snap.sources.filter(s => s.state === 'degraded').map(s => s.name), asks: [], at: snap.generatedAt,
    };
    reading.asks = asksOf(reading, snap);
    if (before) reading.since = difference(core, snap, before, label);
    return reading;
  }

  /** Every service nobody calls, with what it reaches: the only journeys teia can guess at. */
  function waysIn(core, snap, changes) {
    const called = new Set(snap.edges.map(e => e.to)), calls = new Set(snap.edges.map(e => e.from));
    return snap.nodes.filter(n => n.kind === 'service' && !called.has(n.id) && calls.has(n.id)).map(n => ({ ...readJourney(core, snap, changes, n.id, 'journey', { text: `from:${n.id}`, entry: n.id }), name: n.id }));
  }

  /** Labels that put at least two services together, which could name journeys until there is a better one. */
  function sharedLabels(core, snap) {
    const services = snap.nodes.filter(n => n.kind === 'service'), first = k => k === 'team' ? 0 : k.endsWith('namespace') ? 1 : 2;
    return core.labelKeys(snap).filter(k => {
      const values = services.map(n => n.labels?.[k]).filter(Boolean);
      return new Set(values).size < values.length;
    }).sort((a, b) => first(a) - first(b) || (a < b ? -1 : 1)).slice(0, 6);
  }

  // ---- words

  const count = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
  const list = (items, most = 3) => {
    const shown = items.slice(0, items.length > most ? most - 1 : most), rest = items.length - shown.length;
    const all = rest ? [...shown, `${rest} more`] : shown;
    return all.length < 2 ? all.join('') : `${all.slice(0, -1).join(', ')} and ${all.at(-1)}`;
  };
  const capital = text => text.charAt(0).toUpperCase() + text.slice(1);
  const percent = share => share > 0 && share < .001 ? 'under 0.1%' : share < 1 && share >= .995 ? 'over 99%'
    : `${share * 100 < 10 ? Math.round(share * 1000) / 10 : Math.round(share * 100)}%`;
  const time = ms => ms >= 1000 ? `${Math.round(ms / 100) / 10} s` : `${Math.round(ms)} ms`;

  /** A reason without its jargon. The number stays the same one the map shows. */
  function plain(r) {
    switch (r.cause) {
      case 'errors': return `${percent(r.value)} of calls fail`;
      case 'latency': return `1 call in 20 takes ${time(r.value)} or longer`;
      case 'saturation': return `${percent(r.value)} of ${(r.what ?? 'capacity').replace(/ used$/, '')} in use`;
      case 'backlog': return `${Math.round(r.value).toLocaleString('en-US')} messages waiting`;
      default: return r.summary;
    }
  }

  /** What the call in trouble is for, in the words of the flows file that declares it. */
  function purpose(j) {
    const step = j.purposes.find(p => p.to === j.cause?.part) ?? j.purposes[0];
    return step?.purpose ? `The call to “${step.purpose}” is ${step.health}.` : '';
  }

  /** What whoever calls the journey feels, before any cause. */
  function felt(j) {
    if (!j.cause) return undefined;
    if (j.incoming === undefined) return 'Nobody measures how many calls coming in fail.';
    if (j.incoming === 'some') return 'Some of the calls coming in fail.';
    if (!j.incoming && j.cause.reason.cause === 'latency') return undefined;
    if (!j.incoming) return 'No failed call coming in was measured: the trouble is inside.';
    return j.measured < .995 ? `${capital(percent(j.incoming))} of the measured calls coming in fail. teia measures ${percent(j.measured)} of them.` : `${capital(percent(j.incoming))} of the calls coming in fail.`;
  }

  /** A team whose own parts are fine can still depend on trouble. That is not the team failing. */
  const borrowed = j => !!j.cause && j.cause.team !== j.name && !j.parts.some(p => p.team === j.name && (p.health === 'failing' || p.health === 'degraded'));

  function sentence(j) {
    if (j.cause) return `${j.cause.part}: ${plain(j.cause.reason)}.`;
    const third = j.parts.length > j.inside;
    if (j.state === 'unknown') return j.blind.length === j.inside ? `teia ${j.inside === 1 ? `does not see ${third ? j.blind[0].id : 'its only part'}` : `sees none of its ${j.inside} parts`} first-hand, so nobody can say whether it works.`
      : 'teia cannot measure how it is entered, so nobody can say whether it works.';
    if (j.state === 'partly') {
      const seen = j.inside - j.blind.length - j.unmeasured.length;
      return [`Nothing wrong in the parts teia can judge, ${seen} of ${j.inside}.`,
        j.blind.length ? `It cannot see inside ${list(j.blind.map(p => p.id))}.` : '',
        j.unmeasured.length ? `It does not measure whether ${list(j.unmeasured.map(p => p.id))} ${j.unmeasured.length === 1 ? 'works' : 'work'}.` : '',
        j.cut ? 'The journey goes on past the parts teia followed.' : ''].filter(Boolean).join(' ');
    }
    return `${j.inside === 1 ? 'Its one part is' : j.inside === 2 ? 'Both parts are' : `All ${j.inside} parts are`} seen first-hand and healthy.${third ? ' Third parties are seen only from the outside.' : ''}`;
  }

  const NUMBERS = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine'];
  const say = n => NUMBERS[n] ?? String(n);
  const of = (r, state) => r.journeys.filter(j => j.state === state);

  /** The first line a person reads, and the one after it. */
  function answer(r) {
    if (!r.parts) return { first: 'teia has not seen any part yet.', rest: 'This page fills in by itself once a source reports one.' };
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
      : r.sourcesDown.length ? `No problem in sight, but ${list(r.sourcesDown)} did not answer.`
      : r.blind.length * 2 > r.inside ? 'No problem in sight, which proves little.'
      : unsure.length ? unsure.length === total ? 'teia cannot tell whether your journeys work.' : `No problem in sight, but teia cannot tell for ${unsure.length <= 2 ? list(unsure.map(j => j.name)) : `${unsure.length} of ${total} journeys`}.`
      : partly.length ? partly.length === total ? 'No problem in the parts teia sees.' : 'No problem in sight.'
      : total === 1 ? `${capital(r.journeys[0].name)} is working.` : total === 2 ? 'Both journeys are working.' : `All ${say(total).toLowerCase()} journeys are working.`;
    const rest = [], dim = r.blind.length * 2 > r.inside || r.sourcesDown.length > 0;
    const name = js => js.length <= 2 ? capital(list(js.map(j => j.name))) : say(js.length);
    const be = (js, one, many) => js.length === 1 ? one : many;
    if (lead.length === 1) rest.push(felt(lead[0]) ?? '');
    if (failing.length && of(r, 'degraded').length) rest.push(`${name(of(r, 'degraded'))} ${be(of(r, 'degraded'), 'is', 'are')} degraded.`);
    if ((bad.length || dim) && unsure.length) rest.push(`teia cannot tell for ${unsure.length <= 2 ? list(unsure.map(j => j.name)) : say(unsure.length).toLowerCase()}.`);
    if (partly.length && (bad.length || unsure.length || fine.length)) rest.push(`${name(partly)} ${be(partly, 'shows', 'show')} no problem, with parts out of sight.`);
    if (fine.length && (bad.length || unsure.length || partly.length)) rest.push(fine.length > 2 ? `The other ${fine.length} work.` : `${name(fine)} ${be(fine, 'works', 'work')}.`);
    return { first, rest: rest.join(' ') };
  }

  const sources = names => `The ${names.length === 1 ? 'source' : 'sources'} ${list(names)}`;

  /** How far teia sees. It is said on every arrival, good news or bad. */
  function sight(r) {
    if (!r.parts) return r.sourcesDown.length ? `${sources(r.sourcesDown)} did not answer.` : 'Nothing to see from here yet.';
    const seen = r.inside - r.blind.length;
    const down = r.sourcesDown.length ? ` ${sources(r.sourcesDown)} did not answer, so what ${r.sourcesDown.length === 1 ? 'it shows' : 'they show'} is missing.` : '';
    const part = r.sourcesPart.length ? ` ${sources(r.sourcesPart)} answered only in part.` : '';
    const outside = r.outside ? ` ${r.outside === 1 ? 'One third party is' : `${say(r.outside)} third parties are`} seen only from the outside.` : '';
    return (r.blind.length ? `teia sees ${seen} of ${r.inside} parts first-hand. It cannot see inside ${list(r.blind.map(n => n.id))}.` : `teia sees all ${r.inside} parts first-hand.`) + outside + down + part;
  }

  function asksOf(r, snap) {
    const asks = [];
    if (!r.parts) return asks;
    for (const name of r.sourcesDown) asks.push({ kind: 'source', what: `Get ${name} answering again`, why: 'Everything it reports is missing from this page.' });
    if (!r.declared) asks.push({ kind: 'journeys', what: 'Say which parts make a journey', why: 'One label on each service, such as “journey: checkout”. Databases and queues join by themselves.' });
    const causes = new Map ();
    for (const j of r.declared ? r.journeys : r.ways) if (j.cause) {
      const known = causes.get(j.cause.id);
      if (known) known.journeys.push(j); else causes.set(j.cause.id, { journeys: [j], cause: j.cause });
    }
    for (const { journeys, cause } of causes.values()) {
      asks.push({ kind: 'trouble', who: cause.team, what: cause.team ? `Ask team ${cause.team} what is being done about ${cause.part}` : `Find out who runs ${cause.part}, and what is being done`, why: `${capital(plain(cause.reason))}. It touches ${r.declared ? '' : 'what comes in through '}${list(journeys.map(j => j.name))}.` });
    }
    const findings = snap.findings.filter((f) => f.kind === 'blind-spot');
    const blind = r.blind.filter(n => n.visibility === 'partial' || findings.some(f => f.subject === n.id));
    if (blind.length) {
      const touched = r.journeys.filter(j => j.blind.some(p => blind.some(n => n.id === p.id)));
      asks.push({ kind: 'sight', what: `Decide whether teia should see ${list(blind.map(n => n.id))}`, why: touched.length ? `Until then nobody can vouch for ${list(touched.map(j => j.name))}.` : `Whatever ${blind.length === 1 ? 'it calls' : 'they call'} is missing from this page.` });
    }
    if (r.undeclared.length) {
      const [first] = r.undeclared;
      const all = !snap.edges.some(e => e.declared);
      asks.push({ kind: 'drift', what: r.undeclared.length === 1 ? `Confirm that ${first.from} should call ${first.to}` : `Confirm ${r.undeclared.length} calls nobody declared`,
        why: all ? 'No flows file has been read. teia drafts one from what it saw.' : r.undeclared.length === 1 ? 'It happens, and no flows file says it should.' : `${list(r.undeclared.map(e => `${e.from} → ${e.to}`), 2)}. No flows file says they should happen.` });
    }
    if (r.noTeam.length) asks.push({ kind: 'owner', what: `Name a team for ${list(r.noTeam.map(n => n.id))}`, why: 'Without the team label, teia cannot say who to ask.' });
    return asks;
  }

  function difference(core, now, before, label) {
    const lines = [], states = [];
    const was = new Map(core.journeyNames(before, label).map(n => [n, readJourney(core, before, [], n, label)]));
    for (const name of core.journeyNames(now, label)) {
      const then = was.get(name), j = readJourney(core, now, [], name, label);
      if (!then) states.push(`${capital(name)} is new.`);
      else if (then.state !== j.state) states.push(`${capital(name)} went from “${STATE_WORD[then.state].toLowerCase()}” to “${STATE_WORD[j.state].toLowerCase()}”.`);
    }
    lines.push(...states.slice(0, 6));
    if (states.length > 6) lines.push(`${states.length - 6} more journeys changed.`);
    const old = new Map(before.nodes.map(n => [n.id, n])), ids = new Set(now.nodes.map(n => n.id)), calls = new Set(before.edges.map(callOf));
    const came = now.nodes.filter(n => !old.has(n.id)).map(n => n.id), left = before.nodes.filter(n => !ids.has(n.id)).map(n => n.id);
    const opened = now.nodes.filter(n => n.visibility === 'full' && old.has(n.id) && old.get(n.id)?.visibility !== 'full').map(n => n.id);
    const ghosts = now.edges.filter(e => e.state === 'ghost' && !calls.has(callOf(e)));
    if (came.length) lines.push(`New on the map: ${list(came)}.`);
    if (left.length) lines.push(`No longer on the map: ${list(left)}.`);
    if (opened.length) lines.push(`teia now sees inside ${list(opened)}.`);
    if (ghosts.length) lines.push(ghosts.length === 1 ? `A call nobody declared began: ${ghosts[0].from} to ${ghosts[0].to}.` : `${ghosts.length} calls started that nobody declared.`);
    return { at: before.generatedAt, lines };
  }

  /** The same answer as text, for the message people write next. */
  function asText(r, when) {
    const { first, rest } = answer(r);
    return [`${first} ${rest}`.trim(), sight(r), '',
      ...r.journeys.filter(j => j.cause || j.state === 'unknown').map(j => `- ${capital(j.name)}: ${STATE_WORD[j.state].toLowerCase()}. ${felt(j) ?? ''} ${sentence(j)} ${j.cause ? `Team: ${j.cause.team ?? 'not known to teia'}.` : ''}`.replace(/ +/g, ' ').trim()),
      '', `From teia, ${when}. teia does not measure customers or revenue.`].join('\n');
  }

  // ============================================================== view

  const CSS = `
/* The document scrolls, as a page does; the map's own page never does. */
:host { height: auto; }
.teia.answer { display: block; min-height: 100vh; min-height: 100dvh; height: auto; overflow: visible; --card: var(--bg); }
.answer.page header { display: block; padding: 14px max(24px, calc((100% - 1180px) / 2)) 26px; border-bottom: 0; }
.bar { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 12px; margin-bottom: 30px; font-size: 14px; }
.bar .logo { display: flex; } .bar .logo svg { width: 24px; height: 24px; }
.bar label { display: flex; align-items: center; gap: 6px; color: var(--ink-2); font-size: 12px; min-width: 0; }
.status { color: var(--ink-2); font-size: 12px; }
h1 { font-size: 28px; line-height: 1.2; font-weight: 600; margin: 0; max-width: 34ch; text-wrap: balance; overflow-wrap: anywhere; }
.answer .rest { font-size: 20px; line-height: 1.35; margin: 8px 0 0; color: var(--ink-2); max-width: 62ch; overflow-wrap: anywhere; }
.answer .sight { display: flex; gap: 10px; margin: 20px 0 0; font-size: 15px; color: var(--ink-2); max-width: 90ch; overflow-wrap: anywhere; }
.sight svg { flex: none; margin-top: 4px; }
.answer main { display: block; max-width: 1228px; margin: 0 auto; padding: 26px 24px 56px; }
h2 { font-size: 15px; font-weight: 600; margin: 0 0 8px; overflow-wrap: anywhere; }
h3 { font-size: 13px; font-weight: 600; margin: 26px 0 8px; }
.answer p { margin: 8px 0; max-width: 64ch; }
.answer ul, .answer ol { list-style: none; margin: 0; padding: 0; }
.quiet { font-size: 12px; color: var(--muted); }
.head { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px 16px; margin-bottom: 6px; }
.head h2 { margin: 0; }
.choices { display: flex; flex-wrap: wrap; gap: 6px; }
.find { display: flex; flex-wrap: wrap; align-items: center; gap: 6px 12px; margin: 6px 0 10px; color: var(--ink-2); }
.find input { flex: 0 1 280px; min-width: 0; height: 32px; padding: 4px 10px; border: 1px solid var(--line-2); border-radius: 6px; background: var(--field); }

.answer .rows { margin: 0 -8px; }
.rows > li { position: relative; border-bottom: 1px solid var(--line); display: grid; grid-template-columns: 180px 400px minmax(0, 1fr); gap: 8px 28px; align-items: center; padding: 16px 8px; }
.rows > li:hover, .small > li:hover { background: var(--panel); }
.rows > li > * { min-width: 0; }
/* The name is the link; the whole row opens it. */
.open { color: inherit; text-decoration: none; }
.open::after { content: ""; position: absolute; inset: 0; }
.open:focus-visible { outline: none; }
.open:focus-visible::after { outline: 2px solid var(--accent); outline-offset: -2px; border-radius: 6px; }
.name b { display: block; font-size: 17px; font-weight: 600; overflow-wrap: anywhere; margin-bottom: 2px; }
.words { overflow-wrap: anywhere; }
.words > * { display: block; max-width: 62ch; font-size: 14px; }
.words .felt { font-size: 15px; font-weight: 600; }
.words .by { font-size: 13px; color: var(--muted); margin-top: 2px; }
.verdict { display: inline-flex; align-items: center; gap: 6px; font-weight: 500; color: var(--ink-2); white-space: nowrap; }
.verdict.failing { color: var(--err-text); }
.verdict.degraded { color: var(--warn-text); }
.small { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(214px, 100%), 1fr)); gap: 2px 20px; }
.small > li { position: relative; min-height: 32px; display: flex; align-items: center; justify-content: space-between; gap: 10px; padding: 4px 6px; border-radius: 4px; }
.small .open { min-width: 0; overflow-wrap: anywhere; }

.strand { display: block; max-width: 100%; height: auto; flex: none; }
.small .strand { max-width: 60%; }
.strand text { font-size: 12px; font-weight: 500; fill: var(--ink); }
.under { fill: var(--bg); }
.mark { fill: var(--ink-2); stroke: var(--ink-2); }
.mark.blind { fill: url(#teia-hatch); stroke: var(--hatch); }
.mark.vis-none { fill: none; stroke: var(--stale); stroke-dasharray: 3 2; }
.mark.failing { fill: var(--failing); stroke: var(--failing); }
.mark.degraded { fill: var(--degraded); stroke: var(--degraded); }
.mark.blind.failing, .mark.blind.degraded { fill: url(#teia-hatch); stroke-width: 1.5; }
.mark.vis-none.failing, .mark.vis-none.degraded { fill: none; stroke-width: 1.5; }
.sign { stroke: var(--card); stroke-width: 2; stroke-linecap: round; fill: none; }
.sign.failing { stroke: var(--failing); } .sign.degraded { stroke: var(--degraded); }
.thread { stroke: var(--ink-2); stroke-width: 1.5; fill: none; }
.thread.fine { stroke-width: 1; }
.thread.failing { stroke: var(--failing); stroke-width: 3; } .thread.degraded { stroke: var(--degraded); stroke-width: 3; }
.thread.stale { stroke: var(--stale); stroke-dasharray: 5 4; }
.hatch { stroke: var(--hatch); }
.glyph { stroke: currentColor; stroke-width: 2; fill: none; }
.glyph.solid { fill: currentColor; }
.defs { position: absolute; width: 0; height: 0; }

.legend-row { display: flex; flex-wrap: wrap; gap: 6px 22px; margin-top: 14px !important; font-size: 12px; color: var(--muted); }
.legend-row li { display: flex; align-items: center; gap: 6px; }
.two { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 28px 48px; margin-top: 36px; }
.first { margin: 0 0 34px; }
.asks { display: grid; gap: 12px; overflow-wrap: anywhere; }
.asks + .btn { margin-top: 12px; }
.asks b { display: block; font-weight: 600; font-size: 14px; }
.asks span { color: var(--ink-2); }
.lines { display: grid; gap: 6px; overflow-wrap: anywhere; }
.answer .no-data { border-top: 1px solid var(--line); padding-top: 10px; }
.answer pre { margin: 8px 0; padding: 10px 14px; border: 1px solid var(--line); border-radius: 6px; background: var(--panel); font: 12px/1.6 ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; overflow: auto; }
.by-hand { flex-basis: 100%; }
.by-hand textarea { display: block; width: 100%; min-height: 140px; margin-top: 6px; padding: 8px 10px; border: 1px solid var(--line-2); border-radius: 6px; background: var(--field); color: var(--ink); font: inherit; }
.only-heard { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
@container teia (max-width: 900px) {
  .rows > li { grid-template-columns: minmax(0, 1fr) minmax(0, 1.4fr); }
  .words { grid-column: 1 / -1; }
}
@container teia (max-width: 640px) {
  .answer.page header { padding: 12px 16px 20px; }
  .bar { margin-bottom: 20px; }
  .status { flex-basis: 100%; order: 1; }
  h1 { font-size: 24px; }
  .answer .rest { font-size: 17px; }
  .answer .sight { font-size: 14px; }
  .answer main { padding: 20px 16px 40px; }
  .answer .rows { margin: 0; }
  .rows > li { grid-template-columns: minmax(0, 1fr); padding: 14px 0; }
  .name { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
  .two { grid-template-columns: minmax(0, 1fr); }
  .answer .btn, .find input { height: 40px; }
  .small > li { min-height: 40px; }
}`;

  const FEW = 8, MARKS = 40;
  const SIZES = { row: { w: 20, h: 34, gap: 5, thread: 30, tall: 44, pad: 2, label: 20 }, small: { w: 6, h: 12, gap: 2, thread: 8, tall: 16, pad: 2, label: 0 } };
  const SIGHT = { seen: 'seen first-hand', blind: 'out of sight', declared: 'only declared', outside: 'a third party' };
  const isBad = health => health === 'failing' || health === 'degraded';
  const describe = p => `${p.id}, ${isBad(p.health) ? `${p.health}, ` : ''}${SIGHT[p.sight]}`;

  // Everything a snapshot names goes in through text nodes and setAttribute:
  // names come from telemetry, and no one checked them.
  const make = (e, attrs, kids) => {
    for (const [k, v] of Object.entries(attrs ?? {})) {
      if (v == null || v === false) continue;
      if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else e.setAttribute(k, v === true ? '' : v);
    }
    e.append(...kids.flat().filter(k => k != null && k !== false && k !== ''));
    return e;
  };
  const el = (tag, attrs, ...kids) => make(document.createElement(tag), attrs, kids);
  const sv = (tag, attrs, ...kids) => make(document.createElementNS('http://www.w3.org/2000/svg', tag), attrs, kids);
  const picture = (w, h, ...kids) => sv('svg', { width: w, height: h, viewBox: `0 0 ${w} ${h}`, 'aria-hidden': 'true' }, ...kids);

  /** One part. Its fill says how teia knows it, its height and sign that it is in trouble; color only repeats that. */
  function stitch(p, x, mid, s) {
    const bad = isBad(p.health), height = bad ? s.tall : s.h, top = mid - height / 2, cx = x + s.w / 2, small = s.w < 10;
    const how = p.sight === 'declared' ? 'vis-none' : p.sight === 'seen' ? '' : 'blind';
    return [
      sv('rect', { class: 'under', x, y: top, width: s.w, height, rx: small ? 1 : 2 }),
      sv('rect', { class: `mark ${how} ${bad ? p.health : ''}`.trim(), x: x + .5, y: top + .5, width: s.w - 1, height: height - 1, rx: small ? 1 : 2 }),
      bad && !small ? sv('path', { class: how ? `sign ${p.health}` : 'sign', d: p.health === 'failing'
        ? `M${cx - 4.5} ${mid - 4.5}L${cx + 4.5} ${mid + 4.5}M${cx + 4.5} ${mid - 4.5}L${cx - 4.5} ${mid + 4.5}` : `M${cx} ${mid - 6}V${mid + 1}M${cx} ${mid + 4.5}V${mid + 6}` }) : null,
    ];
  }

  /** The parts a strand has room for, trouble first, in the order calls reach them. */
  function shownParts(j) {
    if (j.parts.length <= MARKS) return j.parts;
    const keep = new Set([...j.parts].sort((a, b) => RANK[b.health] - RANK[a.health] || a.depth - b.depth).slice(0, MARKS));
    return j.parts.filter(p => keep.has(p));
  }

  /**
   * A journey as one thread: a mark for each part, in the order calls reach
   * it, side by side when they are reached at the same step. The thread
   * between two steps is whole, in trouble, or dashed when only declared.
   */
  function strand(j, size = 'row') {
    const parts = shownParts(j), steps = [...new Set(parts.map(p => p.depth))].sort((a, b) => a - b);
    const long = parts.length * 25 + steps.length * 25 > 440;
    const s = SIZES[long ? 'small' : size], mid = s.pad + s.tall / 2, depth = new Map(j.parts.map(p => [p.id, p.depth]));
    const threads = [], marks = [], centre = new Map();
    let x = s.pad;
    steps.forEach((at, i) => {
      const into = j.links.filter(e => depth.get(e.to) === at && depth.get(e.from) < at), worst = Math.max(0, ...into.map(e => RANK[e.health]));
      if (i && into.length) {
        const how = worst > 1 ? worst === 3 ? 'failing' : 'degraded' : into.every(e => e.state === 'stale') ? 'stale' : s.label ? '' : 'fine';
        threads.push(sv('path', { class: `thread ${how}`.trim(), d: `M${x} ${mid}H${x + s.thread}` }));
      }
      if (i) x += s.thread;
      parts.filter(p => p.depth === at).forEach((p, k) => {
        if (k) x += s.gap;
        marks.push(...stitch(p, x, mid, s));
        centre.set(p.id, x + s.w / 2);
        x += s.w;
      });
    });
    const target = s.label ? centre.get(j.cause?.part) : undefined;
    const text = target === undefined ? '' : j.cause.part.length > 30 ? `${j.cause.part.slice(0, 29)}…` : j.cause.part;
    const words = text.length * 6.8, width = Math.max(x + s.pad, words), height = mid * 2 + (text ? s.label : 0);
    const label = text ? [sv('path', { class: 'thread', d: `M${target} ${mid + s.tall / 2 + 1}V${mid + s.tall / 2 + 6}` }),
      sv('text', { x: Math.min(Math.max(target, words / 2), width - words / 2), y: height - 2, 'text-anchor': 'middle' }, text)] : [];
    const names = parts.slice(0, 12).map(describe).join('; ') + (j.parts.length > 12 ? `; and ${j.parts.length - 12} more` : '');
    return sv('svg', { class: 'strand', role: 'img', width, height, viewBox: `0 0 ${width} ${height}`, 'aria-label': `The order calls reach its parts: ${names}` }, threads, marks, label);
  }

  // Each state has its own shape beside its word.
  const GLYPH = {
    failing: () => sv('path', { class: 'glyph', d: 'M4.5 4.5L11.5 11.5M11.5 4.5L4.5 11.5' }),
    degraded: () => sv('path', { class: 'glyph solid', d: 'M8 3.5L13 12.5H3Z' }),
    unknown: () => sv('path', { class: 'glyph', d: 'M5.5 6A2.5 2.5 0 1 1 8 8.6V10M8 12V13.6' }),
    partly: () => sv('rect', { class: 'mark blind', x: 1.5, y: 5, width: 13, height: 6 }),
    working: () => sv('path', { class: 'glyph', d: 'M1 8H15' }),
  };
  const stateWord = state => el('span', { class: `verdict ${state}` }, picture(16, 16, GLYPH[state]()), STATE_WORD[state]);

  const ago = (at, now) => {
    const minutes = Math.max(1, Math.round((now - Date.parse(at)) / 60_000));
    return minutes < 60 ? `${minutes} min` : minutes < 2880 ? `${Math.floor(minutes / 60)} h ${minutes % 60} min` : `${Math.floor(minutes / 1440)} days`;
  };
  /** Who and since when. What teia does not know is said, not left out. */
  function who(j, now) {
    if (!j.cause) return j.teams.length ? `${j.teams.length === 1 ? 'Team' : 'Teams'} ${j.teams.join(', ')}.` : 'No part of it names a team.';
    return `${j.cause.team ? `Team ${j.cause.team}` : `${j.cause.part} names no team`}. ${j.cause.since ? `For ${ago(j.cause.since, now)}.` : 'teia did not see it start.'}`;
  }

  const DAY = 86_400_000;
  const dayTime = at => new Date(at).toLocaleString('en-GB', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });
  const clock = at => new Date(at).toLocaleTimeString('en-GB');

  function mount(host, opts) {
    const { core, page } = global.TeiaUI;
    page.loadFont();
    const api = core.safeApiBase(opts.api, location.href), aborter = new AbortController();
    const params = new URLSearchParams(location.search);
    const state = { snap: null, changes: [], earlier: { state: 'loading' }, connected: false, error: '', asked: false, find: '', allAsks: false,
      key: (params.get('journeyKey') || '').trim(), by: (params.get('by') || '').trim(), cluster: (params.get('cluster') || '').trim(), clusters: [] };
    // Coming back from a team's map: teams are a way to group, not journeys.
    if (['team', 'namespace'].includes(state.key)) { state.by ||= state.key; state.key = ''; }
    if (['light', 'dark'].includes(params.get('theme'))) host.dataset.theme = params.get('theme');

    const box = () => el('div');
    const at = { head: box(), first: box(), top: box(), rows: box(), asks: box(), since: box() };
    const status = el('span', { class: 'status' }), heard = el('span', { class: 'only-heard', role: 'status' });
    const whole = el('a', { class: 'btn' }, 'Whole map');
    const copyBtn = el('button', { type: 'button', class: 'btn', onclick: copy }, 'Copy as text'), byHand = el('div', { class: 'by-hand', hidden: true });
    const pick = el('select', { class: 'btn', 'aria-label': 'Cluster', onchange: () => setCluster(pick.value) }), cluster = el('label', { hidden: true }, 'Cluster', pick);
    const find = el('input', { type: 'search', autocomplete: 'off', spellcheck: 'false', oninput: () => { state.find = find.value; render(); } });
    const search = el('label', { class: 'find', hidden: true }, 'Find a journey, a team or a part', find);
    const logo = el('span', { class: 'logo' });
    logo.innerHTML = page.logo; // teia's own drawing, not data
    const hatch = sv('pattern', { id: 'teia-hatch', width: 7, height: 7, patternUnits: 'userSpaceOnUse', patternTransform: 'rotate(45)' }, sv('path', { class: 'hatch', d: 'M3.5 0V7' }));
    const legend = [['a part teia sees first-hand', ''], ['a part it cannot see inside', 'blind'], ['a part only declared', 'vis-none']]
      .map(([text, how]) => el('li', {}, picture(28, 20, sv('rect', { class: `mark ${how}`.trim(), x: 8.5, y: 1.5, width: 10, height: 17, rx: 2 })), text));
    const body = el('main', { hidden: true }, at.first,
      el('section', {}, at.top, search, at.rows,
        el('ul', { class: 'legend-row' }, legend, el('li', {}, picture(28, 20, sv('path', { class: 'thread', d: 'M0 10H28' })), 'calls, in the order they are made'))),
      el('div', { class: 'two' }, el('section', {}, el('h2', {}, 'To decide or ask for'), at.asks),
        el('section', {}, at.since, el('p', { class: 'quiet no-data' }, 'Not here, because teia has no data for it: customers affected, revenue, service targets and deploys.'))));
    const app = el('div', { class: 'teia page answer' }, sv('svg', { class: 'defs', 'aria-hidden': 'true' }, sv('defs', {}, hatch)),
      el('header', {}, el('div', { class: 'bar' }, logo, el('b', {}, 'All journeys'), cluster, el('span', { class: 'spacer' }), status, copyBtn, whole, byHand), at.head), body, heard);
    const style = el('style', {}, page.style + CSS);
    const root = host.shadowRoot || host.attachShadow({ mode: 'open' });
    root.replaceChildren(style, app);

    // ------------------------------------------------------------ links

    const label = () => state.key || core.journeyKeyOf(state.snap);
    /** The map, for the cluster and theme shown here. */
    function mapURL(extra = {}) {
      const url = new URL(opts.map, location.href);
      const all = { cluster: state.cluster, theme: host.dataset.theme, journeyKey: state.key, ...extra };
      for (const [k, v] of Object.entries(all)) if (v) url.searchParams.set(k, v);
      return url.href;
    }
    /** Where a journey opens: today, the map filtered to it, at the part in trouble. */
    function journeyURL(j, key) {
      const select = j.parts.some(p => p.id === j.cause?.part) ? j.cause.part : '';
      // The map reads "a:b" as a label and its value, so such a name says its label too.
      const name = /[:=]/.test(j.name) ? `${key}=${j.name}` : j.name;
      return mapURL({ journey: name, journeyKey: key === core.journeyKeyOf(state.snap) ? state.key : key, select });
    }
    function remember() {
      const url = new URL(location.href);
      for (const [k, v] of [['by', state.by], ['cluster', state.cluster]]) if (v) url.searchParams.set(k, v); else url.searchParams.delete(k);
      if (url.href !== location.href) history.replaceState(null, '', url);
    }

    // --------------------------------------------------------- drawing

    /** Puts new content in place only when it differs, and keeps the focus where it was. */
    function put(target, ...kids) {
      const next = el('div', {}, ...kids);
      if (next.innerHTML === target.innerHTML) return;
      const focus = target.contains(root.activeElement) ? root.activeElement.dataset.k : undefined;
      target.replaceChildren(...next.childNodes);
      if (focus) [...target.querySelectorAll('[data-k]')].find(e => e.dataset.k === focus)?.focus({ preventScroll: true });
    }

    function row(j, key, now, { way = false, team = false } = {}) {
      const other = team && borrowed(j), alarm = other ? '' : felt(j), more = j.parts.length - shownParts(j).length;
      const href = way ? mapURL({ journey: `from:${j.name}`, select: j.parts.some(p => p.id === j.cause?.part) ? j.cause.part : '' }) : journeyURL(j, key);
      const by = team && !j.cause ? '' : who(j, now);
      return el('li', {},
        el('div', { class: 'name' }, el('b', {}, el('a', { class: 'open', href, 'data-k': `open ${j.name}` }, way ? `Through ${j.name}` : capital(j.name))),
          other ? el('span', { class: 'verdict' }, 'Depends on trouble') : stateWord(j.state)),
        el('div', {}, strand(j), more ? el('span', { class: 'quiet' }, `and ${more} more parts`) : null),
        el('div', { class: 'words' },
          alarm ? el('span', { class: j.incoming ? 'felt' : '' }, alarm) : null,
          el('span', {}, other ? `Its own parts show no problem. It depends on ${j.cause.part}, run by ${j.cause.team ? `team ${j.cause.team}` : 'nobody teia knows'}.` : `${sentence(j)} ${purpose(j)}`.trim()),
          by ? el('span', { class: 'by' }, by) : null));
    }
    const quiet = (title, journeys, key) => journeys.length ? [el('h3', {}, `${title}: ${journeys.length}`), el('ul', { class: 'small' }, journeys.map(j =>
      el('li', {}, el('a', { class: 'open', href: journeyURL(j, key), 'data-k': `open ${j.name}` }, capital(j.name), el('span', { class: 'only-heard' }, `. ${STATE_WORD[j.state]}`)), strand(j, 'small'))))] : [];

    function rows(shown, now) {
      const team = shown.label === 'team';
      const hits = shown.journeys.filter(j => `${j.name} ${j.teams.join(' ')} ${j.parts.map(p => p.id).join(' ')}`.toLowerCase().includes(state.find.trim().toLowerCase()));
      const large = shown.journeys.length > FEW, of = s => hits.filter(j => j.state === s);
      // A team's own trouble comes before trouble it only depends on.
      const loud = (large ? hits.filter(j => ['failing', 'degraded', 'unknown'].includes(j.state)) : hits);
      if (team) loud.sort((a, b) => Number(borrowed(a)) - Number(borrowed(b)) || 0);
      return [
        loud.length ? el('ul', { class: 'rows' }, loud.map(j => row(j, shown.label, now, { team }))) : null,
        ...(large ? [...quiet('No problem in sight, with parts out of sight', of('partly'), shown.label), ...quiet('Working, seen end to end', of('working'), shown.label)] : []),
        hits.length ? null : el('p', {}, `No journey, team or part has “${state.find}” in its name.`),
      ];
    }

    const choice = (text, value) => el('button', { type: 'button', class: state.by === value ? 'btn on' : 'btn', 'aria-pressed': String(state.by === value), 'data-k': `by ${value}`, onclick: () => { state.by = value; remember(); render(); } }, text);

    function firstJourney() {
      return el('section', { class: 'first' }, el('h2', {}, 'Name your first journey'),
        el('p', {}, 'A journey is what somebody comes to do, such as paying for a basket. Put one label on each service that takes part. Databases, queues and third parties join by themselves.'),
        el('pre', {}, el('code', {}, 'labels:\n  journey: checkout')));
    }

    function since(reading) {
      const e = state.earlier, title = text => el('h2', {}, text), note = text => el('p', { class: 'quiet' }, text);
      if (e.state === 'loading') return [title('What changed'), note('Looking for an earlier round…')];
      if (e.state === 'off') return [title('What changed'), el('p', { class: 'quiet' }, 'teia stores no earlier round here, so this page cannot say what changed. Turn history on (', el('code', {}, 'history.directory'), ') to see it.')];
      if (e.state === 'error') return [title('What changed'), note('The stored rounds could not be read, so this page cannot say what changed.')];
      if (e.state === 'none' || !reading.since || Date.parse(reading.at) - Date.parse(reading.since.at) < 60_000) return [title('What changed'), note('History is on, and no earlier round is stored yet.')];
      const age = Date.parse(reading.at) - Date.parse(reading.since.at), week = age > 6.5 * DAY && age < 8 * DAY;
      return [title(week ? 'Since last week' : `Since ${dayTime(reading.since.at)}`),
        reading.since.lines.length ? el('ul', { class: 'lines' }, reading.since.lines.map(l => el('li', {}, l))) : el('p', {}, 'Nothing differs.'),
        note(`${week ? `Two rounds, ${dayTime(reading.since.at)} and now.` : 'Two rounds, then and now: the oldest one stored, up to a week back.'} What came and went in between is not shown.`)];
    }

    let held = false, waiting = false, lastHeadline = '';
    function render() {
      if (held) { waiting = true; return; } // a row must not change between press and release
      const headline = (first, rest, far) => {
        put(at.head, el('h1', {}, first), rest ? el('p', { class: 'rest' }, rest) : null,
          far ? el('p', { class: 'sight' }, picture(26, 14, sv('rect', { class: 'mark blind', x: .5, y: .5, width: 25, height: 13, rx: 2 })), el('span', {}, far)) : null);
        if (lastHeadline && lastHeadline !== first) heard.textContent = first;
        lastHeadline = first;
      };
      whole.href = mapURL();
      copyBtn.disabled = body.hidden = !state.snap;
      if (!state.snap) {
        if (state.error) headline('teia did not answer.', state.error); else headline(state.asked ? 'teia is still reading its sources.' : 'Reading your journeys…', state.asked ? 'This page fills in by itself after the first round.' : '');
        return renderStatus();
      }
      const now = Date.now(), before = state.earlier.snap, key = label();
      const reading = state.reading = read(core, state.snap, { changes: state.changes, before, label: key });
      const by = state.by && state.by !== key ? read(core, state.snap, { changes: state.changes, label: state.by }) : null;
      const shown = by?.declared ? by : reading, said = answer(reading);
      headline(said.first, said.rest, sight(reading));
      put(at.first, reading.declared || !reading.parts ? null : firstJourney());
      const teams = reading.declared && key !== 'team' && reading.noTeam.length < reading.inside;
      const title = shown === reading ? reading.declared ? 'Your journeys' : reading.ways.length ? 'Where calls come in' : 'No calls seen yet' : shown.label === 'team' && reading.declared ? 'What each team runs and depends on' : `By ${shown.label}, a stand-in for journeys`;
      put(at.top, el('div', { class: 'head' }, el('h2', {}, title),
        teams ? el('div', { role: 'group', 'aria-label': 'Group by', class: 'choices' }, choice('By journey', ''), choice('By team', 'team'))
          : reading.labels.length ? el('div', { role: 'group', 'aria-label': 'Group by a label you already have', class: 'choices' }, choice('Where calls come in', ''), reading.labels.map(l => choice(`By ${l}`, l))) : null),
      !reading.declared && reading.labels.length ? el('p', { class: 'quiet' }, 'A label you already have says who runs a service or where, not what it is for, so read that grouping with care.') : null);
      search.hidden = shown.journeys.length <= FEW;
      if (search.hidden) state.find = find.value = '';
      put(at.rows, shown.declared ? rows(shown, now) : el('ul', { class: 'rows' }, shown.ways.map(j => row(j, key, now, { way: true }))));
      const asks = state.allAsks ? reading.asks : reading.asks.slice(0, 4);
      put(at.asks, asks.length ? el('ol', { class: 'asks' }, asks.map(a => el('li', {}, el('b', {}, a.what), el('span', {}, a.why)))) : el('p', { class: 'quiet' }, 'Nothing to decide from what teia sees.'),
        asks.length < reading.asks.length ? el('button', { type: 'button', class: 'btn', onclick: () => { state.allAsks = true; render(); } }, `Show ${reading.asks.length - asks.length} more`) : null);
      put(at.since, since(reading));
      renderStatus();
    }

    function renderStatus() {
      const at = state.snap?.generatedAt, seconds = at ? Math.max(0, Math.round((Date.now() - Date.parse(at)) / 1000)) : 0;
      const age = seconds < 60 ? `${seconds} s` : ago(at, Date.now());
      const text = !state.snap ? '' : state.connected ? `Updated ${age} ago` : `Not connected. This is from ${clock(at)}, ${age} ago.`;
      if (status.textContent !== text) status.textContent = text;
    }

    async function copy() {
      const named = state.snap.cluster ? `cluster ${state.snap.cluster}, ` : '';
      const text = asText(state.reading, named + dayTime(state.snap.generatedAt));
      byHand.hidden = true;
      try { await navigator.clipboard.writeText(text); heard.textContent = copyBtn.textContent = 'Copied'; later(() => { copyBtn.textContent = 'Copy as text'; }, 3000); }
      catch {
        // Browsers keep the clipboard from pages served over plain HTTP.
        const area = el('textarea', { readonly: true, 'aria-label': 'The answer as text' });
        area.value = text;
        byHand.replaceChildren(el('span', { class: 'status' }, 'The browser did not allow copying. Copy the selected text with Ctrl+C or Command+C.'), area);
        byHand.hidden = false;
        area.focus(); area.select();
      }
    }

    // ------------------------------------------------------------ data

    const timers = new Set();
    const later = (fn, ms) => { const t = setTimeout(() => { timers.delete(t); fn(); }, ms); timers.add(t); };
    const url = path => api + path + (state.cluster ? `${path.includes('?') ? '&' : '?'}cluster=${encodeURIComponent(state.cluster)}` : '');
    async function get(path) {
      const answer = await fetch(url(path), { signal: aborter.signal, headers: { Accept: 'application/json' } });
      if (answer.ok) return answer.json();
      const said = await answer.json().catch(() => null);
      throw Object.assign(new Error(typeof said?.error === 'string' ? said.error : `HTTP ${answer.status}`), { status: answer.status });
    }
    const say = error => error.status ? `${capital(error.message)}.` : 'The page keeps trying.';

    let es = null, delay = 1000, visit = 0;
    function take(raw) {
      const snap = core.sanitize(raw);
      state.asked = true;
      if (state.cluster && snap.cluster !== state.cluster) return;
      if (!snap.generatedAt) { render(); return; } // no round finished yet
      state.snap = snap; state.error = '';
      renderCluster(); render();
    }
    const isChange = c => c && typeof c.subject === 'string' && typeof c.type === 'string' && typeof c.at === 'string';
    async function load() {
      const mine = visit;
      const [snap, changes] = await Promise.all([get('snapshot'), get('changes').catch(() => [])]);
      if (mine !== visit) return;
      state.changes = (Array.isArray(changes) ? changes : []).filter(isChange);
      take(snap);
    }

    /** The stored round nearest to a week ago. Two small questions: the full list can hold thousands. */
    async function lookBack() {
      const mine = visit;
      const range = (from, to) => get(`history?from=${encodeURIComponent(new Date(from).toISOString())}&to=${encodeURIComponent(new Date(to).toISOString())}`);
      let earlier;
      try {
        const now = Date.now(), known = await range(now - 1000, now), oldest = Date.parse(known.availablePeriod?.from);
        if (!known.enabled) earlier = { state: 'off' };
        else if (!Number.isFinite(oldest)) earlier = { state: 'none' };
        else {
          const from = Math.max(oldest, now - 7 * DAY) - 1000;
          let found = [];
          for (const reach of [600_000, DAY, 8 * DAY]) if (!found.length) found = (await range(from, from + reach)).snapshots ?? [];
          const first = found.reduce((a, b) => a && a.generatedAt <= b.generatedAt ? a : b, null);
          earlier = first ? { state: 'found', snap: core.sanitize(await get(`history/${encodeURIComponent(first.id)}`)) } : { state: 'none' };
        }
      } catch (error) { earlier = { state: error.status === 404 ? 'none' : 'error' }; }
      if (mine !== visit || aborter.signal.aborted) return;
      state.earlier = earlier;
      if (state.snap) render();
    }

    function connect() {
      if (es || aborter.signal.aborted) return;
      const mine = visit;
      es = new EventSource(url('stream'));
      es.addEventListener('snapshot', event => {
        delay = 1000;
        let raw;
        try { raw = JSON.parse(event.data); } catch { return; } // a malformed event is skipped
        state.connected = true;
        state.changes = [...state.changes, ...(Array.isArray(raw?.changes) ? raw.changes : []).filter(isChange)].slice(-300);
        take(raw);
      });
      es.onopen = () => { state.connected = true; renderStatus(); };
      es.onerror = () => {
        state.connected = false;
        renderStatus();
        if (es?.readyState !== EventSource.CLOSED) return; // the browser is trying again
        es = null;
        later(() => { if (mine === visit) start(); }, delay);
        delay = Math.min(30_000, delay * 2);
      };
    }
    const start = () => load().catch(error => { if (!aborter.signal.aborted && !state.snap) { state.error = say(error); render(); } }).finally(connect);

    function renderCluster() {
      const current = state.snap?.cluster || state.cluster, names = state.clusters.length ? state.clusters : [current];
      cluster.hidden = !current;
      if ([...pick.options].map(o => o.value).join('\n') !== names.join('\n')) pick.replaceChildren(...names.map(n => el('option', { value: n }, n)));
      pick.disabled = names.length < 2;
      pick.value = current;
      document.title = current ? `Journeys in words · ${current} · teia` : 'Journeys in words · teia';
    }
    function setCluster(name) {
      visit++;
      es?.close(); es = null;
      Object.assign(state, { cluster: name, snap: null, changes: [], earlier: { state: 'loading' }, connected: false, asked: false, error: '' });
      lastHeadline = '';
      remember(); render(); start(); lookBack();
    }

    const hold = () => { held = true; }, release = () => later(() => { held = false; if (waiting) { waiting = false; render(); } }, 0);
    app.addEventListener('pointerdown', hold);
    app.addEventListener('click', () => { held = false; }, true); // the press is over: what it asks for shows at once
    for (const type of ['pointerup', 'pointercancel']) addEventListener(type, release, { signal: aborter.signal });
    addEventListener('keydown', event => {
      if (event.key !== '/' || event.ctrlKey || event.metaKey || event.altKey || search.hidden || ['INPUT', 'TEXTAREA', 'SELECT'].includes(root.activeElement?.tagName)) return;
      event.preventDefault(); find.focus();
    }, { signal: aborter.signal });
    const ticker = setInterval(renderStatus, 1000), hourly = setInterval(lookBack, 3_600_000);

    render();
    get('clusters').then(all => { state.clusters = (Array.isArray(all?.clusters) ? all.clusters : []).map(c => String(c?.name ?? '')).filter(Boolean); renderCluster(); }).catch(() => { /* one scope */ });
    start(); lookBack();

    return {
      destroy() { aborter.abort(); es?.close(); clearInterval(ticker); clearInterval(hourly); timers.forEach(clearTimeout); root.replaceChildren(); },
    };
  }

  const TeiaAnswer = { read, answer, sight, sentence, felt, purpose, plain, borrowed, asText, list, count, capital, percent, ORDER, STATE_WORD, mount };
  if (typeof module === 'object' && module.exports) module.exports = TeiaAnswer;
  else global.TeiaAnswer = TeiaAnswer;
})(typeof window !== 'undefined' ? window : globalThis);
