import { definePrototype } from '@protohq/cli';
import { Controls } from './Controls';

export const meta = definePrototype({ title: 'Controls, tags and findings', spec: 'system', states: [{ id: 'all', label: 'Every control' }] });

export default function Prototype() {
  return <Controls />;
}
