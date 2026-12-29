// The words of teia's answer page (ui/teia-answer.js). People act on them
// without opening the map, so silence may never read as good news.
//
//   node --test internal/api/teia-answer.test.mjs
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { describe, it } from 'node:test';

const require = createRequire(import.meta.url);
const { core } = require('./ui/teia-ui.js');
const { answer, asText, borrowed, calledBy, callSays, calm, felt, plain, purpose, reach, read, sentence, sight, STATE_WORD, stepsOf, verdict, wayIn } = require('./ui/teia-answer.js');

const node = (id, extra = {}) => ({ id, kind: 'service', visibility: 'full', health: 'healthy', sources: [], ...extra, labels: { journey: 'checkout', team: 'shop', ...extra.labels } });
const edge = (from, to, extra = {}) => ({ from, to, state: 'ok', declared: true, observed: true, health: 'healthy', requestRate: 5, errorRate: 0, signals: [], sources: [], ...extra });
const errors = value => [{ cause: 'errors', health: 'failing', value, limit: .05, summary: '' }];
const snapshot = (nodes, edges = [], extra = {}) => core.sanitize({ round: 1, generatedAt: '2026-10-15T12:00:00Z', nodes, edges, ...extra });
const reading = (nodes, edges = [], options = {}, extra = {}) => read(core, snapshot(nodes, edges, extra), options);
const state = (...parts) => reading(...parts).journeys[0].state;
const unseen = { visibility: 'partial' }, named = journey => ({ labels: { journey } });

describe('answer page: the state of a journey', () => {
  it('says working only when every part of ours is seen, measured and healthy', () => {
    const web = node('web'), orders = node('orders'), calls = [edge('web', 'orders')];
    assert.equal(state([web, orders], calls), 'working');
    assert.equal(state([web, node('orders', unseen)], calls), 'partly');
    assert.equal(state([web, node('orders', { errorsUnknown: true })], calls), 'partly');
    assert.equal(state([web, node('orders', { health: 'unknown' })], calls), 'partly');
    assert.equal(state([node('web', unseen), orders], calls), 'unknown');
    assert.equal(state([node('web', { errorsUnknown: true }), orders], calls), 'unknown');
    assert.equal(state([node('web', { visibility: 'none', health: 'unknown' })]), 'unknown');
    assert.equal(state([web, node('bank', { kind: 'external', visibility: 'partial', labels: { journey: '' } })], [edge('web', 'bank')]), 'working');
  });

  it('counts every service as a start when they only call each other', () => {
    const circle = [edge('a', 'b'), edge('b', 'a')];
    assert.equal(state([node('a'), node('b')], circle), 'working');
    assert.equal(state([node('a'), node('b', unseen)], circle), 'unknown');
    assert.equal(state([node('a'), node('b', { errorsUnknown: true })], circle), 'unknown');
  });

  it('believes the callers about a scope without a service, and says it cannot see inside', () => {
    const db = extra => reading([node('db', { kind: 'database', ...unseen, ...extra })]).journeys[0];
    assert.equal(db().state, 'partly');
    assert.match(sentence(db()), /cannot see inside db/);
    assert.equal(db({ health: 'unknown' }).state, 'unknown');
  });

  it('does not vouch for a journey that goes on past what teia followed', () => {
    const far = ['a', 'b', 'c'].map(id => node(id, named('')));
    const [j] = reading([node('web'), ...far], [edge('web', 'a'), edge('a', 'b'), edge('b', 'c')]).journeys;
    assert.equal(j.state, 'partly');
    assert.match(sentence(j), /goes on past the parts teia followed/);
  });

  it('says that third parties are seen only from the outside', () => {
    const bank = node('bank', { kind: 'external', visibility: 'partial', labels: { journey: '' } });
    const said = extra => sentence(reading([node('web', extra), bank], [edge('web', 'bank')]).journeys[0]);
    assert.equal(said({}), 'Its one part is seen first-hand and healthy. Third parties are seen only from the outside.');
    assert.equal(said(unseen), 'teia does not see web first-hand, so nobody can say whether it works.');
  });

  it('names what it cannot measure apart from what it cannot see', () => {
    const [j] = reading([node('web'), node('a', unseen), node('b', { errorsUnknown: true })], [edge('web', 'a'), edge('web', 'b')]).journeys;
    assert.equal(sentence(j), 'Nothing wrong in the parts teia can judge, 1 of 3. It cannot see inside a. It does not measure whether b works.');
  });
});

describe('answer page: the words', () => {
  it('says all is well only when it is', () => {
    const two = [node('web'), node('shelf', named('browse'))];
    assert.equal(answer(reading(two)).first, 'Both journeys are working.');
    assert.equal(answer(reading([two[0]])).first, 'Checkout is working.');
    const down = reading(two, [], {}, { sources: [{ name: 'tempo', type: 'tempo', state: 'error' }] });
    assert.equal(answer(down).first, 'No problem in sight, but tempo did not answer.');
    assert.match(sight(down), /The source tempo did not answer, so what it shows is missing\./);
    assert.equal(down.asks[0].what, 'Get tempo answering again');
    assert.match(sight(reading(two, [], {}, { sources: [{ name: 'tempo', type: 'tempo', state: 'degraded' }] })), /answered only in part/);
  });

  it('does not lead with good news when most parts are out of sight', () => {
    const r = reading([node('web'), node('a', unseen), node('b', unseen)], [edge('web', 'a'), edge('web', 'b')]);
    assert.equal(answer(r).first, 'No problem in sight, which proves little.');
    assert.match(sight(r), /1 of 3 parts/);
  });

  it('tells failed calls coming in, none failed, some measured and nobody measured apart', () => {
    const outside = node('edge', named('')), db = node('db', { health: 'failing', reasons: errors(.2) });
    const said = into => felt(reading([outside, node('web'), db], [edge('edge', 'web', into), edge('web', 'db')]).journeys[0]);
    assert.equal(said({ errorRate: .18 }), '18% of the calls coming in fail.');
    assert.equal(said({ errorRate: .5, errorCoverage: .1 }), '50% of the measured calls coming in fail. teia measures 10% of them.');
    assert.match(said({}), /^No failed call coming in was measured/);
    assert.match(said({ errorsUnknown: true }), /^Nobody measures/);
    // Nobody on the map calls web: its own failures are the ones coming in.
    assert.match(felt(reading([node('web', { health: 'failing', errorRate: .12, reasons: errors(.12) })]).journeys[0]), /^12%/);
  });

  it('never rounds a failure away', () => {
    const [r] = errors(.0004);
    assert.equal(plain(r), 'under 0.1% of calls fail');
    assert.equal(plain({ ...r, value: .998 }), 'over 99% of calls fail');
    assert.equal(plain({ ...r, value: 1 }), '100% of calls fail');
  });

  it('says what it does not know: when it began, who runs it', () => {
    const r = reading([node('web', { health: 'failing', errorRate: .1, reasons: errors(.1), labels: { team: '' } })]);
    assert.equal(r.journeys[0].cause.since, undefined);
    assert.equal(r.journeys[0].cause.team, undefined);
    assert.match(asText(r, 'today'), /Team: not known to teia\./);
  });

  it('never calls the place where the trail ends a cause', () => {
    const db = node('db', { kind: 'database', health: 'failing', reasons: errors(.2), labels: { team: '' } });
    const r = reading([node('web', { health: 'failing', errorRate: .2, reasons: errors(.2) }), db], [edge('web', 'db', { health: 'failing', reason: 'save the order', reasons: errors(.2) })]);
    const [j] = r.journeys, all = [...Object.values(answer(r)), sight(r), sentence(j), felt(j), purpose(j), asText(r, 'today'), ...r.asks.flatMap(a => [a.what, a.why]), ...Object.values(STATE_WORD)].join(' ');
    assert.doesNotMatch(all, /cause/i);
    assert.equal(purpose(j), 'The call to “save the order” is failing.');
  });

  it('does not call a team failing for a part somebody else runs', () => {
    const nodes = [node('report', { labels: { team: 'finance', journey: '' } }), node('db', { kind: 'database', health: 'failing', reasons: errors(.2), labels: { team: 'shop' } })];
    const teams = reading(nodes, [edge('report', 'db')], { label: 'team' }).journeys;
    assert.deepEqual(teams.map(t => [t.name, borrowed(t)]), [['finance', true], ['shop', false]]);
  });
});

const third = (id, extra) => node(id, { kind: 'external', visibility: 'partial', labels: { journey: '' }, ...extra });
describe('journey page', () => {
  const shop = (extra = {}) => reading(
    [node('web'), node('orders'), node('payments', { health: 'failing', reasons: errors(.2) }), node('orders-db', { kind: 'database', ...unseen }), node('mail', { visibility: 'none', health: 'unknown' }), third('card')],
    [edge('web', 'orders'), edge('orders', 'payments', { health: 'failing', reason: 'charge the card', reasons: errors(.2), errorRate: .2 }), edge('orders', 'orders-db', { declared: false, state: 'ghost' }), edge('orders', 'mail', { state: 'stale', observed: false }), edge('payments', 'card')], {}, extra);
  const part = (j, id) => j.parts.find(p => p.id === id);

  it('has a first line for every state', () => {
    const first = (...parts) => verdict(reading(...parts).journeys[0]).first;
    assert.equal(verdict(shop().journeys[0]).first, 'Checkout is failing.');
    assert.equal(first([node('web', { health: 'degraded', reasons: [{ ...errors(.02)[0], health: 'degraded' }] })]), 'Checkout is degraded.');
    assert.equal(first([node('web', unseen)]), 'Checkout: teia cannot tell.');
    assert.equal(first([node('web'), node('db', unseen)], [edge('web', 'db')]), 'Checkout shows no problem in sight.');
    assert.equal(first([node('web')]), 'Checkout is working.');
  });

  it('counts how far teia sees so that the numbers add up to what is drawn', () => {
    const r = shop(), [j] = r.journeys;
    assert.equal(reach(j, r), 'This journey has 6 parts: teia sees 3 first-hand, cannot see inside 1 (orders-db), knows 1 only because a file declares it (mail) and sees 1 third party only from the outside (card).');
    assert.equal(reach(reading([node('web')]).journeys[0]), 'teia sees its one part, web, first-hand.');
    assert.equal(reach(reading([node('web'), node('api')]).journeys[0]), 'This journey has 2 parts: teia sees them all first-hand.');
    assert.match(reach(j, shop({ sources: [{ name: 'tempo', type: 'tempo', state: 'error' }] })), /tempo did not answer, so what it shows is missing/);
  });

  it('names the caller of every part, not only its step', () => {
    const [j] = shop().journeys;
    assert.equal(calledBy(j, part(j, 'web')), 'The journey starts here.');
    assert.equal(calledBy(j, part(j, 'card')), 'Called by payments.');
    assert.equal(calledBy(j, part(j, 'mail')), 'Declared as called by orders, not seen.');
    const [k] = reading([node('app', named('other')), node('web'), node('api')], [edge('app', 'web'), edge('web', 'api'), edge('api', 'web')]).journeys.filter(o => o.name === 'checkout');
    assert.equal(calledBy(k, part(k, 'web')), 'The journey starts here, called by app. Also called by api.');
    const [ring] = reading([node('a'), node('b')], [edge('a', 'b'), edge('b', 'a')]).journeys;
    assert.deepEqual(ring.parts.map(p => calledBy(ring, p)), ['Called by b.', 'Called by a.']);
  });

  it('shortens a long step, but never hides the way to the trouble', () => {
    const many = Array.from({ length: 60 }, (_, i) => node(`a${String(i).padStart(2, '0')}`));
    const nodes = [node('web'), ...many, node('z-api'), node('z-db', { kind: 'database', health: 'failing', reasons: errors(.3) })];
    const [j] = reading(nodes, [...many.map(n => edge('web', n.id)), edge('web', 'z-api'), edge('z-api', 'z-db')]).journeys;
    const [, second, third] = stepsOf(j);
    assert.equal(second.parts.length, 8);
    assert.ok(second.parts.some(p => p.id === 'z-api'));
    assert.deepEqual([second.hidden, second.trouble, third.parts[0].id], [53, 0, 'z-db']);
    assert.equal(stepsOf(j, true).reduce((n, s) => n + s.parts.length, 0), j.parts.length);
  });

  it('does not say a call works when nobody measured it', () => {
    const says = extra => callSays({ measured: 1, silent: false, ...extra });
    assert.equal(says({ errorRate: 0 }), 'No failed calls.');
    assert.equal(says({}), 'Failures are not measured.');
    assert.equal(says({ errorRate: 0, measured: .3 }), 'No failed call among those measured.');
    assert.equal(says({ silent: true, errorRate: 0 }), 'Declared, not seen.');
    const [j] = reading([node('web'), node('db', { kind: 'database', health: 'failing', reasons: errors(.3) })], [edge('web', 'db', { requestRate: 0 })]).journeys;
    assert.equal(callSays(j.trail[0]), 'Failures are not measured.');
  });

  it('says trouble without a reason is trouble, not health', () => {
    const [j] = reading([node('web', { health: 'failing' }), node('api')], [edge('web', 'api')]).journeys;
    assert.equal(j.cause, undefined);
    assert.equal(sentence(j), 'web is failing, and teia was not told why.');
    assert.equal(calm(j), sentence(j));
    const [e] = reading([node('web'), node('api')], [edge('web', 'api', { health: 'degraded' })]).journeys;
    assert.equal(sentence(e), 'web → api is degraded, and teia was not told why.');
  });

  it('does not vouch for third parties alone', () => {
    const [j] = reading([third('card', { labels: { journey: 'checkout' } })]).journeys;
    assert.equal(j.state, 'partly');
    assert.match(sentence(j), /only third parties/);
  });

  it('counts declared calls it cannot check apart from calls that are missing', () => {
    const [j] = reading([node('web', unseen), node('api')], [edge('web', 'api', { state: 'stale', observed: false })]).journeys;
    assert.deepEqual([j.silent.length, j.unchecked], [0, 1]);
  });

  it('opens what one part reaches, and nothing for a part that is not there', () => {
    const snap = snapshot([node('web', named('')), node('api', named(''))], [edge('web', 'api')]);
    assert.equal(verdict(wayIn(core, snap, [], 'WEB')).first, 'What comes in through web is working.');
    assert.equal(wayIn(core, snap, [], 'gone'), undefined);
  });

  // The map's color, the list and the journey's page speak about the same
  // journey, over shapes nobody thought of. The seed is fixed.
  it('never contradicts the map or the answer page', () => {
    let seed = 7;
    const roll = n => (seed = (seed * 48271) % 2147483647) % n, pick = (...of) => of[roll(of.length)];
    const seen = new Set();
    for (let round = 0; round < 1500; round++) {
      const nodes = Array.from({ length: 1 + roll(6) }, (_, i) => {
        const visibility = pick('full', 'full', 'full', 'partial', 'none'), health = pick('healthy', 'healthy', 'healthy', 'healthy', 'unknown', 'degraded', 'failing');
        return node(`n${i}`, { kind: pick('service', 'service', 'service', 'database', 'external'), visibility, health, errorsUnknown: !roll(8) || undefined,
          reasons: roll(3) && ['degraded', 'failing'].includes(health) ? [{ ...errors(.2)[0], health }] : [], labels: { journey: pick('checkout', 'checkout', 'browse', '') } });
      });
      const edges = nodes.flatMap(a => nodes.filter(b => a !== b && !roll(3)).map(b => edge(a.id, b.id, { state: pick('ok', 'ok', 'ghost', 'stale'), health: pick('healthy', 'healthy', 'healthy', 'unknown', 'degraded') })));
      const snap = snapshot(nodes, edges), r = read(core, snap);
      for (const j of r.journeys) {
        const why = core.journeyWhy(snap, core.journeyOf(snap, j.name)), where = JSON.stringify({ nodes, edges });
        const map = { failing: 'failing', degraded: 'degraded', unknown: 'unknown', partly: 'healthy', working: 'healthy' }[j.state];
        assert.equal(map, why.health, where);
        if (j.state === 'working') assert.deepEqual(why.unseen, [], where);
        assert.ok(verdict(j).first.toLowerCase().includes({ unknown: 'cannot tell', partly: 'no problem in sight' }[j.state] ?? j.state), where);
        if (!['working', 'partly'].includes(j.state)) assert.doesNotMatch(`${sentence(j)} ${calm(j)}`, /healthy|nothing wrong/i, where);
        assert.equal(stepsOf(j, true).flatMap(s => s.parts).length, j.parts.length, where);
        assert.doesNotMatch([...Object.values(verdict(j)), reach(j, r), calm(j), ...j.parts.map(p => calledBy(j, p))].join(' '), /undefined|NaN|\(\)|\bcause\b/, where);
        seen.add(j.state);
      }
    }
    assert.deepEqual([...seen].sort(), ['degraded', 'failing', 'partly', 'unknown', 'working']);
  });
});

describe('answer page: which journeys', () => {
  it('finds them by the label the map uses', () => {
    const r = reading([node('web', { labels: { journey: '', 'app.kubernetes.io/part-of': 'store' } })]);
    assert.equal(r.label, 'app.kubernetes.io/part-of');
    assert.deepEqual(r.journeys.map(j => j.name), ['store']);
  });

  it('reads a name with a colon as a name, not as a search', () => {
    const [j] = reading([node('web', named('shop:pay')), node('other', { labels: { journey: '', shop: 'pay' } })]).journeys;
    assert.deepEqual(j.parts.map(p => p.id), ['web']);
  });

  it('leads with trouble even before anybody names a journey', () => {
    const r = reading([node('web', { health: 'failing', errorRate: .1, reasons: errors(.1), ...named('') }), node('db', named(''))], [edge('web', 'db')]);
    assert.equal(r.declared, false);
    assert.equal(answer(r).first, 'web is failing.');
    assert.equal(sentence(r.ways[0]), 'web: 10% of calls fail.');
  });

  it('offers only labels that put services together', () => {
    const labelled = (id, team) => node(id, { labels: { journey: '', team, host: id, 'teia.signal.traces': 'true' } });
    assert.deepEqual(reading([labelled('a', 'shop'), labelled('b', 'shop')], [edge('a', 'b')]).labels, ['team']);
  });

  it('does not call an empty map fine', () => {
    const r = reading([]);
    assert.equal(answer(r).first, 'teia has not seen any part yet.');
    assert.doesNotMatch(sight(r), /all 0/);
    assert.deepEqual(r.asks, []);
  });

  it('compares with an earlier round, and only says what differs', () => {
    const before = snapshot([node('web'), node('old')]), same = reading([node('web'), node('old')], [], { before });
    assert.deepEqual(same.since.lines, []);
    const { since } = reading([node('web', unseen), node('new')], [edge('new', 'web', { state: 'ghost', declared: false })], { before });
    assert.deepEqual(since.lines, ['Checkout went from “working” to “no problem in sight”.', 'New on the map: new.', 'No longer on the map: old.', 'A call nobody declared began: new to web.']);
  });
});
