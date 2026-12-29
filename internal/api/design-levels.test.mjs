// design/src/levels/reading.ts turns a snapshot into the words of a proposed
// first page. It is not in the product, but it is what people will judge, so
// it may not read silence as good news.
//
//   node --test internal/api/design-levels.test.mjs
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { describe, it } from 'node:test';
import { answer, asText, borrowed, felt, read, sentence, sight } from '../../design/src/levels/reading.ts';

const { core } = createRequire(import.meta.url)('./ui/teia-ui.js');
const node = (id, extra = {}) => ({ id, kind: 'service', visibility: 'full', health: 'healthy', sources: [], ...extra, labels: { journey: 'checkout', team: 'shop', ...extra.labels } });
const edge = (from, to, extra = {}) => ({ from, to, state: 'ok', declared: true, observed: true, health: 'healthy', requestRate: 5, errorRate: 0, signals: [], sources: [], ...extra });
const errors = value => [{ cause: 'errors', health: 'failing', value, limit: .05, summary: '' }];
const reading = (nodes, edges = [], extra = {}) => read(core, { round: 1, generatedAt: '2026-10-15T12:00:00Z', findings: [], sources: [], coverage: {}, nodes, edges }, extra);
const state = (...parts) => reading(...parts).journeys[0].state;

describe('levels proposal: the words for a journey', () => {
  it('says working only when every part of ours is seen, measured and healthy', () => {
    const web = node('web'), orders = node('orders'), calls = [edge('web', 'orders')];
    assert.equal(state([web, orders], calls), 'working');
    assert.equal(state([web, node('orders', { visibility: 'partial' })], calls), 'partly');
    assert.equal(state([web, node('orders', { errorsUnknown: true })], calls), 'partly');
    assert.equal(state([node('web', { visibility: 'partial' }), orders], calls), 'unknown');
    assert.equal(state([node('web', { errorsUnknown: true }), orders], calls), 'unknown');
    assert.equal(state([node('web', { visibility: 'none', health: 'unknown' })]), 'unknown');
    assert.equal(state([web, node('bank', { kind: 'external', visibility: 'partial', labels: { journey: '' } })], [edge('web', 'bank')]), 'working');
  });

  it('does not lead with good news when most parts are out of sight', () => {
    const r = reading([node('web'), node('a', { visibility: 'partial' }), node('b', { visibility: 'partial' })], [edge('web', 'a'), edge('web', 'b')]);
    assert.equal(answer(r).first, 'No problem in sight, which proves little.');
    assert.match(sight(r), /1 of 3 parts/);
  });

  it('tells failed calls coming in, none failed and nobody measured apart', () => {
    const outside = node('edge', { labels: { journey: '' } }), db = node('db', { health: 'failing', reasons: errors(.2) });
    const said = into => felt(reading([outside, node('web'), db], [edge('edge', 'web', into), edge('web', 'db')]).journeys[0]);
    assert.match(said({ errorRate: .18 }), /^18% of the calls/);
    assert.match(said({}), /^No failed call coming in was measured/);
    assert.match(said({ errorsUnknown: true }), /^Nobody measures/);
    // Nobody on the map calls web: its own failures are the ones coming in.
    assert.match(felt(reading([node('web', { health: 'failing', errorRate: .12, reasons: errors(.12) })]).journeys[0]), /^12%/);
  });

  it('says what it does not know: when it began, who runs it, a source that is down', () => {
    const r = reading([node('web', { health: 'failing', errorRate: .1, reasons: errors(.1), labels: { team: '' } })]);
    assert.equal(r.journeys[0].cause.since, undefined);
    assert.equal(r.journeys[0].cause.team, undefined);
    assert.match(asText(r, 'today'), /Team: not known to teia\./);
    assert.match(sight({ ...r, sourcesDown: ['tempo'] }), /Tempo did not answer/);
  });

  it('does not call a team failing for a part somebody else runs', () => {
    const nodes = [node('report', { labels: { team: 'finance', journey: '' } }), node('db', { kind: 'database', health: 'failing', reasons: errors(.2), labels: { team: 'shop' } })];
    const teams = reading(nodes, [edge('report', 'db')], { label: 'team' }).journeys;
    assert.deepEqual(teams.map(t => [t.name, borrowed(t)]), [['finance', true], ['shop', false]]);
  });

  it('leads with trouble even before anybody names a journey', () => {
    const r = reading([node('web', { health: 'failing', errorRate: .1, reasons: errors(.1), labels: { journey: '' } }), node('db', { labels: { journey: '' } })], [edge('web', 'db')]);
    assert.equal(r.declared, false);
    assert.equal(answer(r).first, 'web is failing.');
    assert.equal(sentence(r.ways[0]), 'web: 10% of calls fail.');
  });
});
