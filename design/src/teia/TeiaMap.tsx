import TeiaUI from 'teia-ui';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { TeiaController, TeiaMountOptions } from '../../../plugins/grafana/src/teia/teia-ui';
import { type Connection, type Served, serve } from './fixture-api';
import { useTheme } from './theme';

/** Works the mounted component the way a person would: by its own controls. */
export type Act = (ui: ShadowRoot, controller: TeiaController) => void | Promise<void>;

export type TeiaMapProps = {
  /** Names the instance: its fixture address and its stored settings. */
  id: string;
  snapshot: Served['snapshot'];
  /** `page` is teia's own page; `panel` is what Grafana shows. */
  mode?: 'page' | 'panel';
  connection?: Connection;
  /** What else teia's API answers in this state. */
  served?: Pick<Served, 'history' | 'clusters'>;
  options?: TeiaMountOptions & { layout?: Record<string, { x: number; y: number }> };
  /** The panel's query state, as Grafana reports it. */
  status?: string;
  act?: Act;
};

// The component keeps settings and filters between visits. A prototype state
// has to look the same every time it is opened, so each mount starts clean.
function forget(id: string) {
  for (const key of Object.keys(localStorage)) if (key.startsWith(`teia.${id}.`)) localStorage.removeItem(key);
  const url = new URL(location.href);
  for (const key of ['journey', 'filter', 'q', 'group', 'select', 'slice', 'cluster', 'legend', 'flow', 'values', 'live', 'teiaView', `teiaView-${id}`]) url.searchParams.delete(key);
  if (url.href !== location.href) history.replaceState(history.state, '', url);
}

/** The real component (internal/api/ui/teia-ui.js), mounted and fed. This draws nothing itself. */
export function TeiaMap({ id, snapshot, mode = 'page', connection = 'live', served, options, status, act }: TeiaMapProps) {
  const theme = useTheme();
  const host = useRef<HTMLDivElement>(null);
  const controller = useRef<TeiaController>(null);
  const [failure, setFailure] = useState('');
  // A state is mounted once; callers remount with `key` to show another.
  const first = useRef({ theme, snapshot, served, options, status, act });

  useLayoutEffect(() => {
    const el = host.current;
    if (!el) return;
    const start = first.current;
    forget(id);
    const source = mode === 'page' ? serve(id, { snapshot: start.snapshot, connection, ...start.served }) : undefined;
    const ui = TeiaUI.mount(el, { mode, storageKey: id, flow: false, theme: start.theme, api: source?.api, ...start.options });
    controller.current = ui;
    if (mode === 'panel' && connection !== 'never') ui.update(start.snapshot());
    // The last thing a page heard before its connection dropped.
    if (mode === 'page' && connection === 'lost') ui.update(start.snapshot());
    if (start.status) ui.setStatus(start.status);
    let left = false;
    const root = el.shadowRoot;
    if (root) {
      const run = start.act;
      drawn(root).then(() => { if (!left) return run?.(root, ui); }).catch((error: unknown) => { if (!left) setFailure(error instanceof Error ? error.message : String(error)); })
        // scripts/screens.mjs waits for it before taking a picture.
        .finally(() => { el.dataset.ready = 'true'; });
    }
    return () => { left = true; ui.destroy(); source?.stop(); controller.current = null; };
  }, [id, mode, connection]);

  useEffect(() => { controller.current?.setTheme(theme); }, [theme]);

  return (
    <>
      <div ref={host} className="teia-host" />
      {failure ? <p role="alert" className="prototype-failure">This state could not be reached in the component: {failure}</p> : null}
    </>
  );
}

const frame = () => new Promise(resolve => setTimeout(resolve, 30));

/** Waits for the first snapshot to be on the map. */
async function drawn(root: ShadowRoot) {
  for (let i = 0; i < 100; i++) {
    if (root.querySelector('#map .node') || root.querySelector<HTMLElement>('#empty')?.textContent?.includes('No communication')) return;
    await frame();
  }
}

/** Finds a control in the component, waiting for it; a control that is gone fails the state loudly. */
export async function control<T extends HTMLElement>(root: ShadowRoot, selector: string, text?: string): Promise<T> {
  for (let i = 0; i < 60; i++) {
    const hit = [...root.querySelectorAll<T>(selector)].find(e => text === undefined || e.textContent?.includes(text));
    if (hit) return hit;
    await frame();
  }
  throw new Error(`no ${selector}${text ? ` with "${text}"` : ''}`);
}
export const press = async (root: ShadowRoot, selector: string, text?: string) => { (await control(root, selector, text)).click(); };
