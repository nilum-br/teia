import './levels.css';
import { type CSSProperties, useCallback, useState } from 'react';
import { type LevelScene, SCENES } from '../fixtures/levels';
import { type Act, TeiaMap } from '../teia/TeiaMap';
import { themes } from '../teia/tokens';
import { capital } from './reading';

const BAR = themes.bar as CSSProperties;

/** Level 3: the real component under its own header, with the way back up above it. */
export function MapLevel({ scene, journey, subject, onUp, onJourney }: {
  scene: LevelScene; journey?: string; subject?: string; onUp?: () => void; onJourney?: () => void;
}) {
  const [data] = useState(() => SCENES[scene]());
  const act = useCallback<Act>((_root, controller) => { if (subject) controller.focus(subject); }, [subject]);
  return (
    <div className="map-level">
      <header className="map-head" style={BAR}>
        <nav aria-label="Level">
          <button type="button" onClick={onUp}>All journeys</button><span aria-hidden="true">/</span>
          {journey ? <><button type="button" onClick={onJourney}>{capital(journey)}</button><span aria-hidden="true">/</span></> : null}<b aria-current="page" tabIndex={-1}>Map</b>
        </nav>
      </header>
      <div className="map-body"><TeiaMap id={`levels-${scene}`} snapshot={() => data.snapshot} options={{ journey }} act={act} /></div>
    </div>
  );
}
