import { definePrototype, type PrototypeProps } from '@protohq/cli';
import { Seam } from './Seam';

export const meta = definePrototype({
  title: 'Proposal 1: the seam',
  spec: 'proposals',
  states: [
    { id: 'middle', label: 'Half way' },
    { id: 'declared', label: 'Mostly what was written' },
    { id: 'seen', label: 'Mostly what was seen' },
  ],
});

export default function Prototype({ state }: PrototypeProps) {
  return <Seam key={state} start={state === 'declared' ? 88 : state === 'seen' ? 12 : 50} />;
}
