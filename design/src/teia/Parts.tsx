import { type ReactNode, useCallback, useLayoutEffect, useRef, useState } from 'react';
import type { TeiaSnapshot } from '../../../plugins/grafana/src/teia/teia-ui';
import { type Act, TeiaMap } from './TeiaMap';
import { useTheme } from './theme';

/**
 * Mounts the real component out of sight, works it with `act`, and hands its
 * shadow root over so parts of it can be shown one by one. A part is a copy of
 * the live element under the live stylesheet: if the component changes, so does
 * the page, and if it is gone the page says so.
 */
export function Parts({ id, mode = 'page', snapshot, act, children }: {
  id: string; mode?: 'page' | 'panel'; snapshot: () => TeiaSnapshot; act?: Act; children: (root: ShadowRoot | null) => ReactNode;
}) {
  const [root, setRoot] = useState<ShadowRoot | null>(null);
  const ready = useCallback<Act>(async (ui, controller) => { await act?.(ui, controller); setRoot(ui); }, [act]);
  return (
    <>
      <div className="off-screen" inert><TeiaMap id={id} mode={mode} snapshot={snapshot} act={ready} /></div>
      {children(root)}
    </>
  );
}

/** Where a part sits, because the component's tokens change with it. */
export type Surface = 'bar' | 'page' | 'panel';
const WRAP: Record<Surface, { app: string; inside: string }> = {
  bar: { app: 'teia page', inside: 'header' }, page: { app: 'teia page', inside: 'div' }, panel: { app: 'teia panel', inside: 'div' },
};

export function Part({ root, selector, text, all = false, surface = 'page', name, children }: {
  root: ShadowRoot | null; selector: string; text?: string; all?: boolean; surface?: Surface; name: string; children: ReactNode;
}) {
  const host = useRef<HTMLDivElement>(null);
  const theme = useTheme();
  const [missing, setMissing] = useState(false);
  useLayoutEffect(() => {
    const el = host.current, sheet = root?.querySelector('style');
    if (!el || !root || !sheet) return;
    const found = [...root.querySelectorAll(selector)].filter(e => text === undefined || e.textContent?.includes(text));
    setMissing(!found.length);
    const shadow = el.shadowRoot ?? el.attachShadow({ mode: 'open' });
    const fix = document.createElement('style');
    // Only what makes the part stand on its own; its look comes from the sheet above.
    fix.textContent = ':host { height: auto !important; container: none !important; } .teia { display: block !important; height: auto !important; overflow: visible !important; background: none !important; } .inside { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; } header.inside { border-radius: 6px; border: 0; padding: 10px 12px; } .inside > .pane { display: block; flex: 1; padding: 0; } .inside > :is(.card-f, .kv, .evidence-card, .empty-state, .hero, .rel, .src) { flex: 1 1 100%; } .empty-state { position: static !important; } .inside > .menu-list { display: block; position: static; } .inside > .ctl { margin-left: 0; }';
    const app = document.createElement('div');
    app.className = WRAP[surface].app;
    const inside = document.createElement(WRAP[surface].inside);
    inside.classList.add('inside');
    inside.append(...(all ? found : found.slice(0, 1)).map(e => e.cloneNode(true)));
    app.append(inside);
    shadow.replaceChildren(sheet.cloneNode(true), fix, app);
    el.dataset.theme = theme;
  }, [root, selector, text, all, surface, theme]);
  return (
    <div className="part">
      <div ref={host} className="part-host" inert />
      <div><h3>{name}</h3><p>{children}</p>{missing ? <p className="missing" role="alert">The component no longer has <code>{selector}</code>.</p> : null}</div>
    </div>
  );
}
