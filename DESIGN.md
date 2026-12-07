# Git for Prompts — Precision Lab Dark Design System

## 1. Product Identity & Aesthetics
- **Aesthetic**: Precision Lab Dark — crisp technical editorial, dark-mode first, high-contrast, minimal, and engineer-focused.
- **Core Principles**:
  1. Single-level card surface hierarchy (`bg-bg-card` `#111216` with `border-white/10`).
  2. Zero double-card container nesting.
  3. Hardware-accelerated 150ms–200ms snappy micro-interactions.
  4. 0% AI Slop (zero decorative violet/purple/lavender gradients, zero floating blobs, zero icon circles).

---

## 2. Color Palette & Dark Theme Tokens

| Token | CSS Variable / Class | Hex / Value | Usage |
|---|---|---|---|
| **Page Background** | `bg-bg-page` / `--bg-page` | `#09090b` | Main application background surface |
| **Elevated Card** | `bg-bg-card` / `--bg-card` | `#111216` | Primary cards, modals, dropdowns (`border-white/10`) |
| **Inset Panel** | `bg-bg-panel` / `--bg-panel` | `#18181b` | Code blocks, terminal windows, inset items |
| **Primary Border** | `border-white/10` / `--border-subtle` | `rgba(255, 255, 255, 0.1)` | Universal card & divider borders |
| **Hover Border** | `hover:border-white/20` | `rgba(255, 255, 255, 0.2)` | Interactive hover state border |
| **Primary Text** | `text-zinc-100` | `#f4f4f5` | Headlines, titles, high-emphasis text |
| **Body Text** | `text-zinc-400` | `#a1a1aa` | Supporting descriptions, paragraph copy |
| **Muted Text** | `text-zinc-500` | `#71717a` | Timestamps, secondary metadata |

### Primary CTAs & Semantic Data Accents
- **Primary Site Action** (`.btn-site-primary`): crisp `#fafafa` background with `#09090b` ink, `min-h-11`, hover `#e4e4e7`.
- **Primary Studio Action** (`.btn-primary`): solid cobalt `#2563eb` background, `#ffffff` ink, hover `bg-blue-500` (`#3b82f6`), `min-h-11`.
- **`BETTER` / Pass Emerald**: `#10b981` (`emerald-500` / `emerald-300` text on `bg-emerald-500/10 border-emerald-500/20`)
- **`WORSE` / Fail Rose**: `#f43f5e` (`rose-500` / `rose-300` text on `bg-rose-500/10 border-rose-500/20`)
- **`UNRELIABLE` / Error Amber**: `#f59e0b` (`amber-500` / `amber-300` text on `bg-amber-500/10 border-amber-500/20`)
- **`CAN'T TELL` Zinc**: `#a1a1aa` (`zinc-400` / `zinc-200` text on `bg-zinc-500/10 border-zinc-700`)
- **Active / Bisect Cobalt & Cyan**: `#2563eb` / `#38bdf8` (`blue-600` / `sky-400`)

---

## 3. Typography Hierarchy

Three typefaces: `Instrument Serif` (single weight, true 400) for display and hero/section headings, `Plus Jakarta Sans` for UI copy and controls, and `JetBrains Mono` (`--font-jetbrains-mono`) for CLI commands, diffs, CI numbers, API keys, and the Monaco editor.

| Role | Font Family | Size / Leading | Weight | Usage |
|---|---|---|---|---|
| **Display** | `font-serif` | 72px desktop / 44px mobile, 1.05 | 400 | Landing hero headline `.type-display` |
| **H1** | `font-serif` | 48px / 32px, 1.1 | 400 | One per page `.type-h1` |
| **H2** | `font-serif` | 32px / 24px, 1.15 | 400 | Section headlines `.type-h2` |
| **H3 / Card Title** | `font-sans` | 18px / 16px, 1.3 | 600 | Card headers `.type-h3` |
| **Page Title** | `font-sans` | 24px, 1.25 | 600 | Studio page titles `.type-page-title` |
| **Lead** | `font-sans` | 20px / 18px, 1.5 | 400 | Intro paragraphs `.type-lead` |
| **Body Copy** | `font-sans` | 16px, 1.6 | 400 | Paragraph copy `.type-body` |
| **Small** | `font-sans` | 14px, 1.5 | 400 | Card secondary text `.type-small` |
| **Labels / Badges** | `font-sans` | 13px, 1.45 | 500 | Sentence case, no tracking `.type-label` |
| **Numbers / Latency** | `font-sans` | 24–32px, `tabular-nums` | 600 | Pass rates, latencies, dates `.type-number` |
| **Code / CLI / CI** | `font-mono` (`JetBrains Mono`) | 12–13px | 400/500 | Literal commands, diffs, CI intervals, keys, editor |

Minimum text size: `12px` (`0.75rem`). Zero `9px/10px/11px` micro-text. Zero uppercase tracked labels. Allowed weights: 400, 500, 600, 700.

---

## 4. Motion & Micro-Interactions

| Class | Easing | Transform / Transition | Usage |
|---|---|---|---|
| `.btn-interactive` | `cubic-bezier(0.23, 1, 0.32, 1)` | `150ms active:scale-97` | Primary & secondary action buttons |
| `.tab-interactive` | `cubic-bezier(0.23, 1, 0.32, 1)` | `150ms active:scale-97` | Navigation links & filter tabs |
| `.icon-pop` | `cubic-bezier(0.175, 0.885, 0.32, 1.275)` | `150ms spring scale` | Copy checkmarks & state toggles |

No hover lift on data cards; hover changes border colour only. No glow, blur, gradient or decorative animation.

---

## 5. Touch Target & Accessibility Standards
- **Minimum Touch Target**: `44px` height/width on all mobile & primary interactive controls (`min-h-11`).
- **Focus Rings**: Accessible `focus-visible:ring-2 focus-visible:ring-blue-500/50`.
- **Reduced Motion**: Fallback `@media (prefers-reduced-motion: reduce)` disabling transforms globally.
- **No Horizontal Overflow**: `overflow-x: clip` / `overflow: clip` on atmospheric section grounds.

---

## 6. Layout, Surfaces, Grounds & Primitives

- **Page grid**: one marketing container, `max-width: 72rem`, horizontal padding 24px desktop / 16px mobile (`.section-shell`). Studio content sits inside the app shell with `p-4 md:p-6`.
- **Section rhythm**: 80px block padding desktop, 56px mobile (`.section-block`).
- **Spacing scale**: 4 / 8 / 12 / 16 / 24 / 32 / 48 / 64 / 80. Card padding 24px, compact rows 16px, grid gaps 16–24px.
- **Radii**: panels 12px (`rounded-xl`), controls 8px (`rounded-lg`), status chips 6px (`rounded-md`). No `rounded-2xl/3xl` cards.
- **Surfaces**: one fill (`bg-bg-card` `#111216`) and one 1px border (`border-white/10`) per element. Never nest cards inside cards — use dividers or spacing.
- **Primitives**: `.panel`, `.btn-site-primary`, `.btn-primary` (cobalt `#2563eb`), `.btn-secondary`, `.btn-ghost`, `.btn-danger` in `globals.css`, plus `shadcn/ui` Radix primitives in `src/components/ui/`.
- **Atmospheric Grounds**: self-contained CSS-only grounds `.bg-halo`, `.bg-ruled`, `.bg-horizon` in `globals.css` using cobalt (`#2563eb`), sky/cyan (`#38bdf8`), and crisp white-alpha rules (zero violet/purple).
- **Eval Charts**: pure inline SVG + Tailwind components in `src/components/domain/evals/eval-charts.tsx` (`BootstrapForestPlot`, `KappaGauge`, `AttemptStackBar`, `BisectStepRail`) with accessible `aria-label` / screen-reader summaries.
- **States**: every async surface keeps loading, empty and error states; empty states explain the next action in one sentence plus one control.
- **Landing hero replica**: one framed `.panel` containing the real dashboard shell on a fixed 1440×900 (390×844) canvas, scaled to fit. The canvas is `inert` with a single `role="img"` — no hover affordance, no focusable links, no navigation from inside the preview.
