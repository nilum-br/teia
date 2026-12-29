import { definePrototype, type PrototypeProps } from '@protohq/cli';
import { MapPage, type SceneName } from './MapPage';

export const meta = definePrototype({
  title: 'A very large map',
  spec: 'screens',
  standalone: true,
  states: [
    { id: 'many-drawn', label: '320 components, drawn' },
    { id: 'many-grouped', label: '1,300 components, grouped' },
  ],
});

export default function Prototype({ state }: PrototypeProps) {
  return <MapPage scene={state as SceneName} />;
}
