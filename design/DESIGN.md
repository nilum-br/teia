---
version: 1
colors:
  # teia’s page
  bg: { light: "#f3f4f6", dark: "#0d1120" }
  bg-2: { light: "#eceef1", dark: "#111627" }
  panel: { light: "#ffffff", dark: "#141a2a" }
  panel-2: { light: "#eef0f3", dark: "#1b2234" }
  line: { light: "#e1e4e9", dark: "rgba(214, 222, 240, .09)" }
  line-2: { light: "#cdd2da", dark: "rgba(214, 222, 240, .17)" }
  ink: { light: "#14171c", dark: "#e7e9ed" }
  ink-2: { light: "#383e49", dark: "#b6bcc6" }
  muted: { light: "#5a616d", dark: "#8d95a1" }
  accent: { light: "#0052e0", dark: "#6f9fff" }
  accent-2: { light: "#0052e0", dark: "#6f9fff" }
  accent-ink: { light: "#ffffff", dark: "#0b1220" }
  healthy: { light: "#2c8f62", dark: "#4aae80" }
  degraded: { light: "#a87406", dark: "#dfa23a" }
  failing: { light: "#d23b3b", dark: "#ea5c5c" }
  unknown: { light: "#7a818d", dark: "#868e9b" }
  hatch: { light: "#838994", dark: "#6f7789" }
  stale: { light: "#7a818d", dark: "#868e9b" }
  edge: { light: "#78808d", dark: "#7a8494" }
  particle: { light: "#4b5361", dark: "#c3c9d3" }
  card: { light: "#ffffff", dark: "#161c2c" }
  card-hi: { light: "#f2f5fb", dark: "#1d2437" }
  field: { light: "#ffffff", dark: "#0d1120" }
  critical: { light: "#d23b3b", dark: "#ea5c5c" }
  warning: { light: "#a87406", dark: "#dfa23a" }
  info: { light: "#0052e0", dark: "#6f9fff" }
  ok-text: { light: "#16764b", dark: "#5cc595" }
  warn-text: { light: "#875800", dark: "#e5ad45" }
  err-text: { light: "#bd2f2d", dark: "#f27878" }
  # The navy bar on teia’s page, the same in both themes
  bar-bg-2: { light: "#020f59", dark: "#020f59" }
  bar-panel: { light: "#0a155f", dark: "#0a155f" }
  bar-panel-2: { light: "#0d1a70", dark: "#0d1a70" }
  bar-field: { light: "#020a33", dark: "#020a33" }
  bar-line: { light: "rgba(247, 248, 255, .10)", dark: "rgba(247, 248, 255, .10)" }
  bar-line-2: { light: "rgba(247, 248, 255, .22)", dark: "rgba(247, 248, 255, .22)" }
  bar-ink: { light: "#f7f8ff", dark: "#f7f8ff" }
  bar-ink-2: { light: "#c9d0ee", dark: "#c9d0ee" }
  bar-muted: { light: "#9aa6d6", dark: "#9aa6d6" }
  bar-accent: { light: "#a9f549", dark: "#a9f549" }
  bar-accent-ink: { light: "#020f59", dark: "#020f59" }
  bar-healthy: { light: "#46d18a", dark: "#46d18a" }
  bar-degraded: { light: "#ffce4a", dark: "#ffce4a" }
  bar-failing: { light: "#ff6b6b", dark: "#ff6b6b" }
  bar-unknown: { light: "#9aa6d6", dark: "#9aa6d6" }
  bar-ok-text: { light: "#46d18a", dark: "#46d18a" }
  bar-warn-text: { light: "#ffce4a", dark: "#ffce4a" }
  bar-err-text: { light: "#ff8f8f", dark: "#ff8f8f" }
  # What a Grafana panel changes
  grafana-bg: { light: "#ffffff", dark: "#181b1f" }
  grafana-card: { light: "#ffffff", dark: "#1e2128" }
  grafana-card-hi: { light: "#f4f6fa", dark: "#252932" }
  grafana-panel: { light: "#ffffff", dark: "#1e2128" }
  grafana-panel-2: { light: "#f0f2f5", dark: "#262a33" }
  grafana-field: { light: "#ffffff", dark: "#111217" }
canvas: bg
pairs:
  # Text: 4.5:1
  - { text: ink, background: bg, large: false }
  - { text: ink, background: bg-2, large: false }
  - { text: ink, background: panel, large: false }
  - { text: ink, background: panel-2, large: false }
  - { text: ink, background: card, large: false }
  - { text: ink, background: card-hi, large: false }
  - { text: ink, background: field, large: false }
  - { text: ink, background: grafana-bg, large: false }
  - { text: ink, background: grafana-card, large: false }
  - { text: ink, background: grafana-card-hi, large: false }
  - { text: ink, background: grafana-panel, large: false }
  - { text: ink, background: grafana-panel-2, large: false }
  - { text: ink, background: grafana-field, large: false }
  - { text: ink-2, background: panel, large: false }
  - { text: muted, background: panel, large: false }
  - { text: accent, background: panel, large: false }
  - { text: accent-2, background: panel, large: false }
  - { text: info, background: panel, large: false }
  - { text: ok-text, background: panel, large: false }
  - { text: warn-text, background: panel, large: false }
  - { text: err-text, background: panel, large: false }
  - { text: accent-ink, background: accent, large: false }
  - { text: bar-ink, background: bar-bg-2, large: false }
  - { text: bar-ink, background: bar-panel, large: false }
  - { text: bar-ink, background: bar-panel-2, large: false }
  - { text: bar-ink, background: bar-field, large: false }
  - { text: bar-ink-2, background: bar-bg-2, large: false }
  - { text: bar-muted, background: bar-bg-2, large: false }
  - { text: bar-ok-text, background: bar-bg-2, large: false }
  - { text: bar-warn-text, background: bar-bg-2, large: false }
  - { text: bar-err-text, background: bar-bg-2, large: false }
  - { text: bar-accent-ink, background: bar-accent, large: false }
  # Marks and icons: 3:1
  - { text: healthy, background: card, large: true }
  - { text: degraded, background: card, large: true }
  - { text: failing, background: card, large: true }
  - { text: unknown, background: card, large: true }
  - { text: critical, background: card, large: true }
  - { text: warning, background: card, large: true }
  - { text: hatch, background: card, large: true }
  - { text: stale, background: bg, large: true }
  - { text: edge, background: bg, large: true }
  - { text: particle, background: bg, large: true }
  - { text: hatch, background: grafana-card, large: true }
  - { text: stale, background: grafana-card, large: true }
  - { text: bar-accent, background: bar-bg-2, large: true }
  - { text: bar-healthy, background: bar-bg-2, large: true }
  - { text: bar-degraded, background: bar-bg-2, large: true }
  - { text: bar-failing, background: bar-bg-2, large: true }
  - { text: bar-unknown, background: bar-bg-2, large: true }
typography:
  families: ["IBM Plex Sans"]
rounded: [1, 2, 3, 4, 6, 8, 10]
spacing: { base: 1 }
motion: { maxDurationMs: 200 }
voice: { not: ["Lorem ipsum", "seamless", "powerful", "smart"] }
---

# teia's design tokens

These are the values [`teia-ui.js`](../internal/api/ui/teia-ui.js) uses today, written down for the gallery and for
Proto. The stylesheet decides: change it there first, then here. `internal/api/design-tokens.test.mjs` fails while
the two differ.

What the marks mean, which rules a change has to keep and how teia writes are in
[docs/design.md](../docs/design.md). How to draw an icon is in [docs/icons.md](../docs/icons.md). They are not
repeated here.

## Colour

`light` and `dark` are the two themes. A name that starts with `bar-` holds only on the top bar of teia's own page,
and one that starts with `grafana-` replaces the page's value inside a Grafana panel.

## Type

IBM Plex Sans, carried by the component; Grafana's own font inside a panel. Weights 400, 500 and 600.

Sizes in px: 10, 10.5, 11, 11.5, 12, 12.5, 13, 13.5, 14, 15, 16, 17

## Measures

| What | Value | Where in the stylesheet |
|---|---|---|
| Control | 30px | `.btn` |
| Control in a panel | 28px | `.teia.panel .btn` |
| Plan line count | 26px | `.ring` |
| Chip | 26px | `.chip` |

| What | Value |
|---|---|
| Card | 196 × 62 px, corners of 6 |
| Hatch | lines 7 px apart at 45°, 1 px wide |
| Dash | 5 px drawn, 4 px open |
| Icon | 20 px grid, 1 px of padding, 1.5 px stroke, corners of 1 |

Spacing has no scale of its own: gaps go from 2 to 18 px by the pixel, tight inside a control and wider between groups.
