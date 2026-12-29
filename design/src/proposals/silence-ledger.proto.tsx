import { definePrototype, type PrototypeProps } from '@protohq/cli';
import { SilenceLedger } from './SilenceLedger';

export const meta = definePrototype({
  title: 'Proposal 3: the silence ledger',
  spec: 'proposals',
  states: [
    { id: 'all', label: 'Every call' },
    { id: 'silent', label: 'Only the silent ones' },
  ],
});

export default function Prototype({ state }: PrototypeProps) {
  return <SilenceLedger only={state === 'silent' ? 'silent' : 'all'} />;
}
