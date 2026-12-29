import { useEffect, useRef, useState } from 'react';
import type { LevelScene } from '../fixtures/levels';
import { JourneyLevel } from './JourneyLevel';
import { MapLevel } from './MapLevel';
import { Strands } from './Strands';

export type Place = { level: 'answer' } | { level: 'journey'; journey: string } | { level: 'map'; journey?: string; subject?: string };

/** The three levels joined up. Going up always lands where you came from; focus follows to the new level's title. */
export function Flow({ scene, start }: { scene: LevelScene; start: Place }) {
  const [place, setPlace] = useState(start), moved = useRef(false), box = useRef<HTMLDivElement>(null);
  const go = (next: Place) => { moved.current = true; setPlace(next); };
  useEffect(() => {
    if (!moved.current) return;
    window.scrollTo(0, 0);
    box.current?.querySelector<HTMLElement>(place.level === 'map' ? '[aria-current="page"]' : 'h1')?.focus();
  }, [place]);
  return (
    <div ref={box}>
      {place.level === 'answer' ? <Strands scene={scene} onOpen={journey => go({ level: 'journey', journey })} onMap={() => go({ level: 'map' })} /> : null}
      {place.level === 'journey' ? <JourneyLevel scene={scene} name={place.journey} onUp={() => go({ level: 'answer' })} onMap={subject => go({ level: 'map', journey: place.journey, subject })} /> : null}
      {place.level === 'map' ? <MapLevel key={`${place.journey}${place.subject}`} scene={scene} journey={place.journey} subject={place.subject} header="proposed" onUp={() => go({ level: 'answer' })} onJourney={() => { if (place.journey) go({ level: 'journey', journey: place.journey }); }} /> : null}
    </div>
  );
}
