import { definePrototype, type PrototypeProps } from '@protohq/cli';
import type { LevelScene } from '../fixtures/levels';
import { Briefing } from './Briefing';

export const meta = definePrototype({
  title: 'Arrival, direction 2: the briefing',
  spec: 'levels',
  standalone: true,
  states: [
    { id: 'well', label: 'All well' },
    { id: 'failing', label: 'One journey failing' },
    { id: 'blind', label: 'Mostly out of sight' },
    { id: 'no-journeys', label: 'No journeys declared' },
    { id: 'many', label: '40 journeys, 300 parts' },
  ],
});

export default function Prototype({ state }: PrototypeProps) {
  return <Briefing key={state} scene={state as LevelScene} />;
}
