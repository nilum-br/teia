import { definePrototype } from '@protohq/cli';
import { Type } from './Type';

export const meta = definePrototype({ title: 'Type and shape', spec: 'system', states: [{ id: 'scale', label: 'Sizes, weights, shape' }] });

export default function Prototype() {
  return <Type />;
}
