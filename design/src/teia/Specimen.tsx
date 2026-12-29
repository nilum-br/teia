import type { TeiaSnapshot } from '../../../plugins/grafana/src/teia/teia-ui';
import { TeiaMap } from './TeiaMap';

export type Places = Record<string, { x: number; y: number }>;
const CARD = { w: 196, h: 62 };
// The room fit() keeps around a map for its controls: 16 left, 64 right, 24 above, 58 below, and 12 under the last card.
const ROOM = { w: 16 + 64, h: 24 + 58 + 12 };

/** Hides the page's controls; the map itself is untouched. */
export function mapOnly(root: ShadowRoot) {
  const style = document.createElement('style');
  style.textContent = 'header, .scope, .floating, .toasts, .map-help, aside { display: none !important; } main { grid-template-columns: minmax(0, 1fr) !important; } .teia { grid-template-rows: 0 0 minmax(0, 1fr) !important; } #stage { grid-row: 1 / -1; } main { grid-row: 3; }';
  root.append(style);
}

/** A few cards and lines of the real map, at their true size, in places chosen here. */
export function Specimen({ id, snapshot, places, select }: { id: string; snapshot: () => TeiaSnapshot; places: Places; select?: string }) {
  const xs = Object.values(places).map(p => p.x), ys = Object.values(places).map(p => p.y);
  const width = Math.max(...xs) - Math.min(...xs) + CARD.w + ROOM.w, height = Math.max(...ys) - Math.min(...ys) + CARD.h + ROOM.h;
  return (
    <div className="specimen">
      <div style={{ width, height }}>
        <TeiaMap id={id} snapshot={snapshot} options={{ layout: places, select }} act={root => mapOnly(root)} />
      </div>
    </div>
  );
}
