import { definePrototype, type PrototypeProps } from '@protohq/cli';
import type { LevelScene } from '../fixtures/levels';
import { Strands } from './Strands';

export const meta = definePrototype({
  title: 'Arrival, direction 1: strands (recommended)',
  spec: 'levels',
  standalone: true,
  states: [
    { id: 'well', label: 'All well' },
    { id: 'failing', label: 'One journey failing' },
    { id: 'blind', label: 'Mostly out of sight' },
    { id: 'no-journeys', label: 'No journeys declared' },
    { id: 'many', label: '40 journeys, 300 parts' },
    { id: 'teams', label: 'One failing, by team' },
  ],
});

export default function Prototype({ state }: PrototypeProps) {
  return state === 'teams' ? <Strands key={state} scene="failing" team /> : <Strands key={state} scene={state as LevelScene} />;
}
