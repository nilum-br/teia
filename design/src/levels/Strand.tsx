import { useId } from 'react';
import { HatchDefs } from '../proposals/Marks';
import type { Journey, Part } from './reading';

const SIZES = { row: { w: 20, h: 34, gap: 5, thread: 30, tall: 44, pad: 2, label: 20 }, small: { w: 6, h: 12, gap: 2, thread: 8, tall: 16, pad: 2, label: 0 } };
const RANK = { failing: 3, degraded: 2, healthy: 1, unknown: 0 };
const SIGHT = { seen: 'seen first-hand', blind: 'out of sight', declared: 'only declared', outside: 'a third party' };
export const describe = (p: Part) => `${p.id}, ${p.health === 'failing' || p.health === 'degraded' ? `${p.health}, ` : ''}${SIGHT[p.sight]}`;

/** One part. Shape carries the meaning; only trouble has a colour. */
export function Stitch({ part, x = 0, y = 0, w = 15, h = 26, tall = 34, hatch }: { part: Part; x?: number; y?: number; w?: number; h?: number; tall?: number; hatch: string }) {
  const bad = part.health === 'failing' || part.health === 'degraded', color = `var(--${part.health})`;
  const height = bad ? tall : h, top = y - height / 2, dim = part.sight !== 'seen', cx = x + w / 2, small = w < 10;
  return (
    <g>
      <rect x={x} y={top} width={w} height={height} rx={small ? 1 : 2} fill="var(--bg)" />
      <rect x={x + .5} y={top + .5} width={w - 1} height={height - 1} rx={small ? 1 : 2} strokeWidth={bad && dim ? 1.5 : 1}
        fill={part.sight === 'declared' ? 'none' : dim ? `url(#${hatch})` : bad ? color : 'var(--ink-2)'}
        stroke={bad ? color : part.sight === 'declared' ? 'var(--stale)' : dim ? 'var(--hatch)' : 'var(--ink-2)'} strokeDasharray={part.sight === 'declared' ? '3 2' : undefined} />
      {bad && !small ? <path d={part.health === 'failing' ? `M${cx - 4.5} ${y - 4.5}L${cx + 4.5} ${y + 4.5}M${cx + 4.5} ${y - 4.5}L${cx - 4.5} ${y + 4.5}` : `M${cx} ${y - 6}V${y + 1}M${cx} ${y + 4.5}V${y + 6}`} stroke={dim ? color : 'var(--card)'} strokeWidth="2" strokeLinecap="round" /> : null}
    </g>
  );
}

/**
 * A journey as one thread. Every mark is one part, in the order calls reach
 * it; parts reached at the same step stand side by side. The thread between
 * steps is what the calls look like: whole, in trouble, or only declared.
 */
export function Strand({ journey, size = 'row' }: { journey: Journey; size?: keyof typeof SIZES }) {
  const hatch = useId(), s = SIZES[size], mid = s.pad + s.tall / 2;
  const steps = [...Map.groupBy(journey.parts, p => p.depth)].sort(([a], [b]) => a - b);
  const depth = new Map(journey.parts.map(p => [p.id, p.depth]));
  let x = s.pad;
  const placed = steps.map(([at, parts], i) => {
    const from = x + (i ? s.thread : 0);
    x = from + parts.length * s.w + (parts.length - 1) * s.gap;
    const into = journey.links.filter(e => depth.get(e.to) === at && (depth.get(e.from) ?? at) < at);
    return { from, to: x, parts, bad: Math.max(0, ...into.map(e => RANK[e.health])), silent: into.length > 0 && into.every(e => e.state === 'stale'), loose: !into.length };
  });
  const width = x + s.pad, height = mid * 2 + (journey.cause ? s.label : 0);
  const target = placed.flatMap(g => g.parts.map((p, i) => ({ id: p.id, x: g.from + i * (s.w + s.gap) + s.w / 2 }))).find(p => p.id === journey.cause?.id);
  const words = (journey.cause?.id.length ?? 0) * 6.6;
  const label = target ? Math.min(Math.max(target.x, words / 2), Math.max(width, words) - words / 2) : 0;
  return (
    <svg className={`strand ${size}`} role="img" width={Math.max(width, s.label ? words : 0)} height={height} viewBox={`0 0 ${Math.max(width, s.label ? words : 0)} ${height}`}
      aria-label={`${journey.name}, in the order calls reach its parts: ${journey.parts.map(describe).join('; ')}`}>
      <HatchDefs id={hatch} />
      {placed.map((g, i) => {
        const before = placed[i - 1], bad = g.bad > 1;
        return (
          <g key={g.from}>
            {before && !g.loose ? <path d={`M${before.to} ${mid}H${g.from}`} stroke={bad ? `var(--${g.bad === 3 ? 'failing' : 'degraded'})` : g.silent ? 'var(--stale)' : 'var(--ink-2)'} strokeWidth={size === 'small' ? 1 : bad ? 3 : 1.5} strokeDasharray={g.silent ? '5 4' : undefined} /> : null}
            {g.parts.map((p, k) => <Stitch key={p.id} part={p} x={g.from + k * (s.w + s.gap)} y={mid} w={s.w} h={s.h} tall={s.tall} hatch={hatch} />)}
          </g>
        );
      })}
      {target && s.label ? <><path d={`M${target.x} ${mid + s.tall / 2 + 1}V${mid + s.tall / 2 + 6}`} stroke="var(--ink-2)" /><text x={label} y={height - 2} textAnchor="middle">{journey.cause?.id}</text></> : null}
    </svg>
  );
}
