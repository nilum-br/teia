import type { TeiaMountOptions, TeiaSnapshot } from '../../../plugins/grafana/src/teia/teia-ui';
import { platform } from '../fixtures/platform';
import { blind, empty, failing, healthy, lastWeek } from '../fixtures/shop';
import type { Connection } from '../teia/fixture-api';
import { type Act, control, press, TeiaMap } from '../teia/TeiaMap';

type Scene = { snapshot: () => TeiaSnapshot; connection?: Connection; options?: TeiaMountOptions; act?: Act };

const select = (subject: string): Act => (_root, ui) => ui.focus(subject);

/** Hands a capture to the comparison through its own upload field. */
async function upload(root: ShadowRoot, side: 'before' | 'after', snapshot: TeiaSnapshot) {
  const input = await control<HTMLInputElement>(root, `input[aria-label="Upload ${side} snapshot"]`);
  const files = new DataTransfer();
  files.items.add(new File([JSON.stringify(snapshot)], `${side}.json`, { type: 'application/json' }));
  input.files = files.files;
  input.dispatchEvent(new Event('change'));
}

const SCENES = {
  healthy: { snapshot: () => healthy() },
  failing: { snapshot: () => failing() },
  blind: { snapshot: blind },
  component: { snapshot: () => healthy(), act: select('orders-db') },
  cause: { snapshot: () => failing(), act: select('orders-db') },
  call: { snapshot: () => healthy(), act: select('inventory->orders-db') },
  journey: { snapshot: () => failing(), act: root => press(root, '.jtab', 'checkout') },
  filters: { snapshot: () => failing(), act: async root => { await press(root, '.ring', 'blind spot'); await press(root, '#filterBtn'); } },
  comparison: { snapshot: () => healthy(), act: async root => {
    await press(root, '#exploreBtn');
    await press(root, '[data-workspace="compare"]');
    await upload(root, 'before', lastWeek());
    await upload(root, 'after', { ...healthy(), changes: [] });
    await control(root, '.comparison-map');
    (await control(root, '#comparisonResult')).scrollIntoView();
  } },
  waiting: { snapshot: empty, connection: 'never' },
  empty: { snapshot: empty },
  disconnected: { snapshot: () => ({ ...failing(190), changes: [] }), connection: 'lost' },
  'many-drawn': { snapshot: () => platform(320) },
  'many-grouped': { snapshot: () => platform(1300) },
} satisfies Record<string, Scene>;

export type SceneName = keyof typeof SCENES;

/** teia's own page, full height, in one of the states that matter. */
export function MapPage({ scene }: { scene: SceneName }) {
  const { snapshot, connection, options, act }: Scene = SCENES[scene];
  return <div className="screen"><TeiaMap key={scene} id={`design-${scene}`} snapshot={snapshot} connection={connection} options={options} act={act} /></div>;
}
