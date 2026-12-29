import { CLUSTERS, LONG, longNames, noJourneys, oneCluster, sliced, sourceDown, stored } from '../fixtures/header';
import { failing, healthy } from '../fixtures/shop';
import { type Act, control, press, TeiaMap, type TeiaMapProps } from '../teia/TeiaMap';
import { MapPage } from './MapPage';

const history: Act = async root => { await press(root, '#liveMenuBtn'); await press(root, '#historyBtn'); await control(root, '[data-history-id]'); };
const filterBy = (...filter: string[]): Act => async root => {
  await press(root, '#filterBtn');
  for (const key of filter) await press(root, `[data-filter-key='${key}']`);
  await press(root, '#filterPanel button', 'Done');
};
const five = filterBy(...[['journey', LONG.journey], ['namespace', LONG.namespace], ['team', LONG.team]].map(k => JSON.stringify(k)), 'state:stale', 'signal:traces');

const SCENES = {
  whole: { snapshot: () => failing() },
  journey: { snapshot: () => failing(), options: { journey: 'checkout' } },
  five: { snapshot: longNames, act: five },
  slices: { snapshot: sliced },
  slice: { snapshot: sliced, act: root => press(root, '.slice-pick .jtab', 'acme') },
  edges: { snapshot: () => healthy(), act: root => press(root, '.ring', 'seen, not declared') },
  'time-menu': { snapshot: () => healthy(), act: root => press(root, '#liveMenuBtn') },
  'view-menu': { snapshot: () => healthy(), act: root => press(root, '#viewBtn') },
  history: { snapshot: () => healthy(), served: { history: stored() }, act: history },
  replayed: { snapshot: () => healthy(), served: { history: stored() }, act: async (root, ui) => { await history(root, ui); await press(root, '[data-history-id]'); } },
  'source-down': { snapshot: sourceDown },
  stale: { snapshot: () => failing(190), connection: 'lost' },
  clusters: { snapshot: oneCluster, served: { clusters: CLUSTERS } },
  'no-journeys': { snapshot: noJourneys },
  panel: { snapshot: () => failing(), mode: 'panel', options: { journey: 'checkout' } },
} satisfies Record<string, Omit<TeiaMapProps, 'id'>>;

export type HeaderScene = keyof typeof SCENES | 'comparison';

/** The two rows above the map, in each state they have to carry. */
export function MapHeader({ scene }: { scene: HeaderScene }) {
  if (scene === 'comparison') return <MapPage scene="comparison" />;
  const props: Omit<TeiaMapProps, 'id'> = SCENES[scene];
  return <div className="screen"><TeiaMap key={scene} id={`design-header-${scene}`} {...props} /></div>;
}
