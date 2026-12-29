import { definePrototype, type PrototypeProps } from '@protohq/cli';
import { MapPage, type SceneName } from './MapPage';

export const meta = definePrototype({
  title: 'Journey, filters and comparison',
  spec: 'screens',
  standalone: true,
  states: [
    { id: 'journey', label: 'One journey' },
    { id: 'filters', label: 'Filters' },
    { id: 'comparison', label: 'Two captures compared' },
  ],
});

export default function Prototype({ state }: PrototypeProps) {
  return <MapPage scene={state as SceneName} />;
}
