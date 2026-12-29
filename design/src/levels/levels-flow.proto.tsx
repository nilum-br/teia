import { definePrototype, type PrototypeProps } from '@protohq/cli';
import { Flow, type Place } from './Flow';

export const meta = definePrototype({
  title: 'Click through: answer, journey, map',
  spec: 'levels',
  standalone: true,
  states: [
    { id: 'answer', label: 'Start at the answer' },
    { id: 'journey', label: 'Start at the journey' },
    { id: 'map', label: 'Start at the map, cause selected' },
  ],
});

const START: Record<string, Place> = { answer: { level: 'answer' }, journey: { level: 'journey', journey: 'checkout' }, map: { level: 'map', journey: 'checkout', subject: 'orders-db' } };

export default function Prototype({ state }: PrototypeProps) {
  return <Flow key={state} scene="failing" start={START[state]} />;
}
