import { definePrototype } from '@protohq/cli';
import { EmptyStates } from './EmptyStates';

export const meta = definePrototype({ title: 'Empty states', spec: 'system', states: [{ id: 'all', label: 'Every empty state' }] });

export default function Prototype() {
  return <EmptyStates />;
}
