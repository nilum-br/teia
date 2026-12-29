import TeiaUI from 'teia-ui';
import { type ReactNode, useEffect } from 'react';

/** A gallery page: a title, one paragraph and sections, set in the component's own type. */
export function Page({ title, lead, wide = false, children }: { title: string; lead: ReactNode; wide?: boolean; children: ReactNode }) {
  // The component loads its font when it mounts; pages without a map ask for it the same way.
  useEffect(() => { TeiaUI.mount(document.createElement('div'), { mode: 'panel', flow: false, storageKey: 'design-font' }).destroy(); }, []);
  return <main className={wide ? 'page wide' : 'page'}><h1>{title}</h1><p>{lead}</p>{children}</main>;
}

export function Section({ title, about, children }: { title: string; about?: ReactNode; children: ReactNode }) {
  return <section><h2>{title}</h2>{about ? <p>{about}</p> : null}{children}</section>;
}
