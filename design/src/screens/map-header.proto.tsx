import { definePrototype, type PrototypeProps } from '@protohq/cli';
import { type HeaderScene, MapHeader } from './MapHeader';

export const meta = definePrototype({
  title: 'The map’s header',
  spec: 'screens',
  standalone: true,
  states: [
    { id: 'whole', label: 'Nothing filtered' },
    { id: 'journey', label: 'One journey' },
    { id: 'five', label: 'Five filters, long names' },
    { id: 'slices', label: 'Slices offered' },
    { id: 'slice', label: 'A slice in use' },
    { id: 'edges', label: 'Only what nobody declared' },
    { id: 'time-menu', label: 'The time menu' },
    { id: 'view-menu', label: 'The view menu' },
    { id: 'history', label: 'History open' },
    { id: 'replayed', label: 'A stored round' },
    { id: 'comparison', label: 'Comparison open' },
    { id: 'source-down', label: 'A source is down' },
    { id: 'stale', label: 'Connection lost' },
    { id: 'clusters', label: 'Several clusters' },
    { id: 'no-journeys', label: 'No journeys' },
    { id: 'panel', label: 'In a Grafana panel' },
  ],
});

export default function Prototype({ state }: PrototypeProps) {
  return <MapHeader scene={state as HeaderScene} />;
}
