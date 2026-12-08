# Git for Prompts Design System

## 1. Product Identity & Aesthetics
- **Aesthetic**: Calm Dark SaaS: neutral charcoal-black surfaces (`#09090b` canvas, `#111113` cards, `#18181b` inset panels), high-contrast typography, one muted steel-blue interactive accent (`#284370`), and semantic colors reserved strictly for evaluation outcomes and subtle stage markers.
- **Core Principles**:
  1. Single-level card surface hierarchy (`bg-bg-card` `#111113` with `border-white/10`).
  2. Zero double-card container nesting.
  3. Hardware-accelerated 150ms–200ms micro-interactions.
  4. Flat `#09090b` canvas across `/` (no full-page grid overlays, decorative gradients, or rainbow pills; only the hero band uses the subtle masked staggered dot wave).

---

## 2. Color Palette & Dark Theme Tokens

| Token | CSS Variable / Class | Hex / Value | Usage |
|---|---|---|---|
| **Page Background** | `bg-bg-page` / `--bg-page` | `#09090b` | Main application background surface |
| **Elevated Card** | `bg-bg-card` / `--bg-card` | `#111113` | Primary cards, modals, dropdowns (`border-white/10`) |
| **Section Band** | `--bg-band` / `bg-bg-card` | `#111113` | Alternate neutral dark section surface |
| **Inset Panel** | `bg-bg-panel` / `--bg-panel` | `#18181b` | Code blocks, terminal windows, inset items |
| **Primary Border** | `border-white/10` / `--border-subtle` | `rgba(255, 255, 255, 0.1)` | Universal card & divider borders |
| **Hover Border** | `hover:border-white/20` | `rgba(255, 255, 255, 0.2)` | Interactive hover state border |
| **Primary Text** | `text-zinc-100` | `#f4f4f5` | Headlines, titles, high-emphasis text |
| **Body Text** | `text-zinc-400` | `#a1a1aa` | Supporting descriptions, paragraph copy |
| **Muted Text** | `text-zinc-500` | `#71717a` | Timestamps, secondary metadata |

### Primary Interactive & Semantic Data Accents
- **Primary Action** (`.btn-primary`): muted steel-blue `#284370` background, `#ffffff` ink, hover `#325287`, `36px` (`2.25rem`) desktop / `44px` (`2.75rem`) mobile. Also used for active navigation tabs and editor actions (`blue-300`).
- **Diffs, Branches & API Delivery (Purple)**: `purple-300` on `bg-purple-500/10 border-purple-400/25` for snapshot diffs, saved version counts, variables (`{{input}}`), and REST API endpoints.
- **`BETTER` / Pass / Clean Held-Out / Added Diff (Green / Emerald)**: `#10b981` (`emerald-300` text on `bg-emerald-500/10 border-emerald-500/20`).
- **Held-Out Caution / Split Guard / Bisect Tab (Yellow)**: `#fde047` (`yellow-300` text on `bg-yellow-500/10 border-yellow-500/20`).
- **Errors (`UNRELIABLE`) / Judge Calibration / CLI Highlights (Orange)**: `#f97316` (`orange-300` text on `bg-orange-500/10 border-orange-500/20`).
- **A/B Comparison Tab & Highlights (Pink)**: `#ec4899` (`pink-300` subtle UI accent for Compare tab and spectrum indicators; never used for failures).
- **Failures, `WORSE` Verdicts, Weak Judges & Culprit Edits (Red)**: `#ef4444` (`red-300` on `bg-red-500/10 border-red-500/25`) paired with `#f43f5e` (`rose-300`) for test failures, removed diff lines, bisect culprits, and destructive actions.
- **`CAN'T TELL` & Structural Chrome (Zinc)**: neutral `zinc-100` / `zinc-300` / `zinc-400` on `bg-bg-panel border-white/10`.

---

## 3. Typography Hierarchy

Three typefaces: `Instrument Serif` (single weight, true 400) for display and hero/section headings, `Plus Jakarta Sans` for UI copy and controls, and `JetBrains Mono` (`--font-jetbrains-mono`) for CLI commands, diffs, CI numbers, API keys, and the Monaco editor.

| Role | Font Family | Size / Leading | Weight | Usage |
|---|---|---|---|---|
| **Landing Display** | `font-serif` | 64px desktop / 38px mobile, 1.05 | 400 | Landing hero headline `.type-landing-display` |
| **Landing H2** | `font-serif` | 48px desktop / 30px mobile, 1.06 | 400 | Landing section headlines `.type-landing-h2` |
| **Display** | `font-serif` | `clamp(2.25rem, 3.6vw, 3.25rem)` (52px max desktop / 36px mobile), 1.08 | 400 | Compact display headline `.type-display` |
| **H1** | `font-serif` | 36px / 28px, 1.1 | 400 | Standalone page heading `.type-h1` |
| **H2** | `font-serif` | 28px / 22px, 1.15 | 400 | Section headlines `.type-h2` |
| **H3 / Card Title** | `font-sans` | 16px, 1.3 | 600 | Card headers `.type-h3` |
| **Page Title** | `font-sans` | 20px, 1.25 | 600 | Studio page titles `.type-page-title` |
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

No hover lift on data cards; hover changes border color only (`hover:border-white/20`).

---

## 5. Touch Target & Accessibility Standards
- **Minimum Target Height**: `44px` on mobile (`< 768px`, `min-h-11`) and `32px–36px` standard on desktop (`>= 768px`; never below `24px` WCAG 2.2 AA SC 2.5.8).
- **Focus Rings**: Accessible `focus-visible:ring-2 focus-visible:ring-blue-500/50`.
- **Reduced Motion**: Fallback `@media (prefers-reduced-motion: reduce)` disabling transforms globally.
- **No Horizontal Overflow**: `overflow-x: clip` on main containers.

---

## 6. Layout, Surfaces & Primitives

- **Page grid**: one marketing container, `max-width: 75rem` (`1200px`), horizontal padding 32px desktop / 16px mobile (`.section-shell`). Studio content sits inside the app shell with `p-4 md:p-5`.
- **Section rhythm**: 96px–112px block padding desktop / 56px mobile on landing (`.landing-section`); 56px desktop / 40px mobile on compact bands (`.section-block`).
- **Spacing scale**: 4 / 8 / 12 / 16 / 20 / 24 / 32 / 40 / 56. Card padding 16–20px (`p-4`/`p-5`), compact rows 10–12px, grid gaps 16–20px.
- **Radii**: panels 12px (`rounded-xl`), controls 8px (`rounded-lg`), status chips 6px (`rounded-md`). No `rounded-2xl/3xl` cards or `rounded-full` status pills.
- **Surfaces**: one fill (`bg-bg-card` `#111113`) and one 1px border (`border-white/10`) per element.
- **Primitives**: `.panel`, `.btn-primary`, `.btn-secondary`, `.btn-ghost`, `.btn-danger` in `src/app/globals.css`, plus `shadcn/ui` Radix primitives (`radix-ui`, `cmdk`, `cva`) in `src/components/ui/`.
- **Eval Charts & Shared Controls**: pure inline SVG + Tailwind components in `src/components/domain/evals/eval-charts.tsx` (`BootstrapForestPlot`, `KappaGauge`, `AttemptStackBar`, `BisectStepRail`) paired with `src/components/domain/evals/eval-ui.tsx`.
- **Dashboard & Studio Surfaces**:
  - **Dashboard Overview** (`src/components/domain/dashboard/dashboard-overview.tsx`): 4-card Eval Health Strip above the repository list.
  - **Prompt Studio Navigation** (`src/components/domain/prompts/prompt-subnav.tsx`): 7 sequential tabs (`1. Overview`, `2. Editor`, `3. Diff`, `4. Tests`, `5. Compare`, `6. Judge Check`, `7. Bisect`) with active muted blue highlight (`bg-primary`).
- **Landing Page (`src/app/(landing)/page.tsx`)**: flat `#09090b` layout with a merged transparent-at-top navbar (`Navbar`) over a masked hero dot wave (`HeroLensWave`), anchor links (`Features`, `How it works`, `CLI`, `FAQ`), Hero + `HeroEvalPreview`, 4-card Features (`#features`), 4-step How it works (`#how-it-works`), CLI + Web Studio (`#cli`), Honest Scope / FAQ (`#faq`), and minimal prior-art footer.
