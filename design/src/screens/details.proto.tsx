import { definePrototype, type PrototypeProps } from '@protohq/cli';
import { MapPage, type SceneName } from './MapPage';

export const meta = definePrototype({
  title: 'Details and where they come from',
  spec: 'screens',
  standalone: true,
  states: [
    { id: 'component', label: 'A component' },
    { id: 'cause', label: 'The component behind a failure' },
    { id: 'call', label: 'A call nobody declared' },
  ],
});

export default function Prototype({ state }: PrototypeProps) {
  return <MapPage scene={state as SceneName} />;
}
