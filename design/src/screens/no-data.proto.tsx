import { definePrototype, type PrototypeProps } from '@protohq/cli';
import { MapPage, type SceneName } from './MapPage';

export const meta = definePrototype({
  title: 'No data',
  spec: 'screens',
  standalone: true,
  states: [
    { id: 'waiting', label: 'No answer yet' },
    { id: 'empty', label: 'Sources answer, nothing seen' },
    { id: 'disconnected', label: 'Connection lost' },
  ],
});

export default function Prototype({ state }: PrototypeProps) {
  return <MapPage scene={state as SceneName} />;
}
