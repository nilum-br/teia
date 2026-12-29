import { definePrototype, type PrototypeProps } from '@protohq/cli';
import { Grammar } from './Grammar';

export const meta = definePrototype({
  title: 'Map grammar',
  spec: 'system',
  states: [
    { id: 'cards', label: 'Cards' },
    { id: 'lines', label: 'Lines' },
  ],
});

export default function Prototype({ state }: PrototypeProps) {
  return <Grammar key={state} show={state === 'lines' ? 'lines' : 'cards'} />;
}
