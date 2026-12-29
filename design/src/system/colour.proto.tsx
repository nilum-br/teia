import { definePrototype, type PrototypeProps } from '@protohq/cli';
import { Colour } from './Colour';

export const meta = definePrototype({
  title: 'Colour',
  spec: 'system',
  states: [
    { id: 'page', label: 'teia’s page' },
    { id: 'bar', label: 'The navy bar' },
    { id: 'grafana', label: 'Inside Grafana' },
  ],
});

export default function Prototype({ state }: PrototypeProps) {
  return <Colour surface={state === 'bar' || state === 'grafana' ? state : 'page'} />;
}
