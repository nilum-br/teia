// The words of teia's answer page (ui/teia-answer.js). People act on them
// without opening the map, so silence may never read as good news.
//
//   node --test internal/api/teia-answer.test.mjs
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { describe, it } from 'node:test';

const require = createRequire(import.meta.url);
const { core } = require('./ui/teia-ui.js');
const { answer, asText, borrowed, felt, plain, purpose, read, sentence, sight, STATE_WORD } = require('./ui/teia-answer.js');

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
