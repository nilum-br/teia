import { definePrototype, type PrototypeProps } from '@protohq/cli';
import { MapLevel } from './MapLevel';

export const meta = definePrototype({
  title: 'The map’s header, today and proposed',
  spec: 'levels',
  standalone: true,
  states: [
    { id: 'today', label: 'Today, under the path' },
    { id: 'proposed', label: 'Proposed' },
  ],
});

export default function Prototype({ state }: PrototypeProps) {
  return <MapLevel key={state} scene="failing" journey="checkout" header={state === 'proposed' ? 'proposed' : 'today'} />;
}
