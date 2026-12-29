// The component's types are the panel's; the module names are Vite aliases for
// internal/api/ui/teia-ui.js (vite.config.ts).
declare module 'teia-ui' {
  import type { TeiaController, TeiaMountOptions } from '../../../plugins/grafana/src/teia/teia-ui';

  type Pictogram = { label: string; icon: string };
  type Point = { x: number; y: number };
  const TeiaUI: {
    /** `layout` is what the comparison uses to give two captures the same places. */
    mount(host: HTMLElement, options: TeiaMountOptions & { layout?: Record<string, Point>; theme?: string; storageKey?: string }): TeiaController;
    core: {
      CATEGORY: Record<string, Pictogram>;
      TECH: Record<string, { cat: string; label: string }>;
      REASON: Record<string, Pictogram>;
      sanitize(raw: unknown): unknown;
      indexSnapshot(snapshot: unknown): unknown;
      buildView(snapshot: unknown, index: unknown): unknown;
      layered(view: unknown): Record<string, Point>;
      categoryOf(node: { kind?: string; tech?: string }): string;
    };
  };
  export default TeiaUI;
}
declare module 'teia-answer' {
  // Typed where it is used: src/levels/reading.ts.
  const TeiaAnswer: unknown;
  export default TeiaAnswer;
}
declare module 'teia-ui?raw' {
  const source: string;
  export default source;
}
