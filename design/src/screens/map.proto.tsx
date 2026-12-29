import { definePrototype, type PrototypeProps } from '@protohq/cli';
import { MapPage, type SceneName } from './MapPage';

export const meta = definePrototype({
  title: 'The map',
  spec: 'screens',
  standalone: true,
  states: [
    { id: 'healthy', label: 'Healthy' },
    { id: 'failing', label: 'One cause, several failures' },
    { id: 'blind', label: 'Many blind spots' },
  ],
});

export default function Prototype({ state }: PrototypeProps) {
  return <MapPage scene={state as SceneName} />;
}
