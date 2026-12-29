import { definePrototype, type PrototypeProps } from '@protohq/cli';
import { Shoreline } from './Shoreline';

export const meta = definePrototype({
  title: 'Proposal 2: the shoreline',
  spec: 'proposals',
  states: [
    { id: 'today', label: 'Today' },
    { id: 'what-if', label: 'What if two were opened' },
  ],
});

export default function Prototype({ state }: PrototypeProps) {
  return <Shoreline key={state} open={state === 'what-if' ? ['recommendations', 'orders-db'] : []} />;
}
