import { type CSSProperties, useMemo } from 'react';
import { failing, healthy } from '../fixtures/shop';
import { type Act, press, TeiaMap } from '../teia/TeiaMap';
import { useTheme } from '../teia/theme';
import { grafanaTokens } from '../teia/tokens';

const openSteps: Act = root => press(root, '#stepsBtn');

export type PanelScene = 'wide' | 'narrow' | 'narrow-steps' | 'query-failed';

/** The component as the Grafana panel mounts it: no page bar, Grafana's surface, data pushed in. */
export function GrafanaPanel({ scene }: { scene: PanelScene }) {
  const theme = useTheme();
  const surface = useMemo(() => ({ '--grafana-panel': grafanaTokens(theme)['--bg'], '--grafana-canvas': grafanaTokens(theme)['--field'] === grafanaTokens(theme)['--bg'] ? 'var(--bg)' : grafanaTokens(theme)['--field'] }) as CSSProperties, [theme]);
  const narrow = scene === 'narrow' || scene === 'narrow-steps';
  return (
    <div className="panel-stage" style={surface}>
      <div className="panel-frame" style={narrow ? { width: 420 } : undefined}>
        <p>Service communication</p>
        <TeiaMap key={scene} id={`design-panel-${scene}`} mode="panel" snapshot={() => ({ ...(scene === 'wide' ? healthy() : failing()), changes: [] })}
          status={scene === 'query-failed' ? 'Query failed: Bad Gateway. The map shows the last data received.' : undefined} act={scene === 'narrow-steps' ? openSteps : undefined} />
      </div>
    </div>
  );
}
