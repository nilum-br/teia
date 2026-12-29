import { definePrototype, type PrototypeProps } from '@protohq/cli';
import { Icons } from './Icons';

export const meta = definePrototype({
  title: 'Icon library',
  spec: 'system',
  states: [
    { id: 'components', label: 'What a component is' },
    { id: 'reasons', label: 'Why it is amber or red' },
  ],
});

export default function Prototype({ state }: PrototypeProps) {
  return <Icons library={state === 'reasons' ? 'reasons' : 'components'} />;
}
