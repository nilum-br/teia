import { useId } from 'react';

/** The map's own hatch (teia-ui.js draws it at 7 px and 45 degrees), for surfaces the component does not draw. */
export function HatchDefs({ id }: { id: string }) {
  return <defs><pattern id={id} width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><path d="M3.5 0V7" stroke="var(--hatch)" strokeWidth="1" /></pattern></defs>;
}

/** The marks of the legend, small. */
export function Mark({ kind }: { kind: 'seen' | 'undeclared' | 'declared' | 'blind' }) {
  const id = useId();
  return (
    <svg className="mark" width="34" height="14" viewBox="0 0 34 14" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
      {kind === 'blind' ? <><HatchDefs id={id} /><rect x="1" y="1" width="32" height="12" rx="2" fill={`url(#${id})`} strokeWidth="1" /></> : null}
      {kind === 'seen' ? <path d="M0 7H34" /> : null}
      {kind === 'declared' ? <path d="M0 7H34" stroke="var(--stale)" strokeDasharray="5 4" /> : null}
      {kind === 'undeclared' ? <><path d="M0 7H11M23 7H34" /><rect x="11" y="1" width="12" height="12" rx="2" /><path d="M14 7H20M17 4V10" /></> : null}
    </svg>
  );
}
