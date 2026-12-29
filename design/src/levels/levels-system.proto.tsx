import { definePrototype } from '@protohq/cli';
import { System } from './System';

export const meta = definePrototype({ title: 'How the levels connect', spec: 'levels', states: [{ id: 'default', label: 'The three levels' }] });

export default function Prototype() {
  return <System />;
}
