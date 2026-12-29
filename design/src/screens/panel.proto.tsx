import { definePrototype, type PrototypeProps } from '@protohq/cli';
import { GrafanaPanel, type PanelScene } from './GrafanaPanel';

export const meta = definePrototype({
  title: 'Grafana panel',
  spec: 'screens',
  standalone: true,
  states: [
    { id: 'wide', label: 'Wide' },
    { id: 'narrow', label: 'Narrow' },
    { id: 'narrow-steps', label: 'Narrow, next steps open' },
    { id: 'query-failed', label: 'Query failed' },
  ],
});

export default function Prototype({ state }: PrototypeProps) {
  return <GrafanaPanel scene={state as PanelScene} />;
}
