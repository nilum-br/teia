// Which side of the seam ("Declared vs seen") knows a call.
//
//   node --test internal/api/seam.test.mjs
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { describe, it } from 'node:test';

const { core } = createRequire(import.meta.url)('./ui/teia-ui.js');
const { sanitize, seamOf } = core;

const nodes = [
  { id: 'web', visibility: 'full' }, { id: 'jobs', visibility: 'partial' }, { id: 'old', visibility: 'none' },
  { id: 'db', visibility: 'full' }, { id: 'mail', visibility: 'none' }, { id: 'bank', kind: 'external', visibility: 'partial' },
];
const call = (from, to, declared, observed, extra = {}) => ({ from, to, declared, observed, state: !observed ? 'stale' : declared ? 'ok' : 'ghost', ...extra });
const sides = edges => {
  const { blind, ...found } = seamOf(sanitize({ nodes, edges }));
  return { blind, ...Object.fromEntries(Object.entries(found).map(([side, list]) => [side, list.map(e => e.from + '->' + e.to)])) };
};

describe('the seam', () => {
  it('splits the calls into what both sides, only the flows files and only the traffic know', () => {
    const found = sides([call('web', 'db', true, true), call('web', 'mail', true, false), call('web', 'bank', false, true)]);
    assert.deepEqual([found.both, found.flows, found.traffic, found.unjudged], [['web->db'], ['web->mail'], ['web->bank'], []]);
  });

  it('never calls a declared call missing when teia cannot see its caller', () => {
    const found = sides([call('jobs', 'db', true, false), call('old', 'db', true, false)]);
    assert.deepEqual(found.flows, []);
    assert.deepEqual(found.unjudged, ['jobs->db', 'old->db']);
  });

  it('waits for a rare call until it is overdue', () => {
    const rare = status => sides([call('web', 'mail', true, false, { expectedFrequencySeconds: 86400, frequency: status && { status } })]);
    for (const status of ['not-due', 'unknown', undefined]) assert.deepEqual(rare(status).unjudged, ['web->mail'], String(status));
    assert.deepEqual(rare('overdue').flows, ['web->mail']);
  });

  it('counts the blind spots as the plan line does: internal, not seen first-hand', () => {
    assert.equal(sides([]).blind, 3);
  });
});
