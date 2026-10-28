# Git for Prompts — Design System Specification

## 1. Product Identity & Aesthetics
- **Aesthetic**: Technical, dark-mode first, minimal, precise, and engineer-focused.
- **Core Principles**:
  1. Single-level card surface hierarchy (`bg-bg-card` `#141414`).
  2. Zero double-card container nesting.
  3. Hardware-accelerated 150ms–200ms snappy micro-interactions.
  4. 0% AI Slop (zero decorative purple gradients, zero floating blobs, zero icon circles).

---

## 2. Color Palette & Dark Theme Tokens

| Token | CSS Variable / Class | Hex Value | Usage |
|---|---|---|---|
| **Page Background** | `bg-bg-page` | `#0a0a0a` | Main application background surface |
| **Card Background** | `bg-bg-card` | `#141414` | Primary cards, modals, dropdowns |
| **Panel Surface** | `bg-bg-panel` | `#1e1e1e` | Code blocks, terminal windows, inner items |
| **Primary Border** | `border-zinc-800/90` | `#27272a` | Universal card & divider borders |
| **Hover Border** | `hover:border-zinc-700` | `#3f3f46` | Interactive hover state border |
| **Primary Text** | `text-zinc-100` | `#f4f4f5` | Headlines, titles, high-emphasis text |
| **Body Text** | `text-zinc-400` | `#a1a1aa` | Supporting descriptions, paragraph copy |
| **Muted Text** | `text-zinc-500` | `#71717a` | Timestamps, secondary metadata |

### Semantic Badges & Accents
- **Immutable / Pass / Success**: `emerald-300` (`#6ee7b7`) with `bg-emerald-500/10 border-emerald-500/20`
- **Fragile / Fail / Delete**: `rose-300` (`#fca5a5`) with `bg-rose-500/10 border-rose-500/20`
- **Primary / Info / Active**: `blue-300` (`#93c5fd`) with `bg-blue-500/10 border-blue-500/20`
- **Credentials / Warning**: `amber-300` (`#fcd34d`) with `bg-amber-500/10 border-amber-500/20`
- **Action buttons / Active navigation** (`.btn-primary`, active nav + repo rows, row action chips): blue tint — `bg-blue-500/12–15`, `border-blue-500/25–35`, `text-blue-200/300`, hover `bg-blue-500/20`. Blue is the only action accent; one accent per surface, states keep emerald/rose/amber semantics.

---

## 3. Typography Hierarchy

Two typefaces only: Instrument Serif (single weight, true 400) for display and section headings, Plus Jakarta Sans for every UI element, label, number and paragraph. System monospace (`ui-monospace` stack, no webfont) is used only inside literal code, CLI commands, API keys and the Monaco editor — never for labels, buttons or headings.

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
| **Code / CLI** | system mono | 12–13px | 400/500 | Literal commands, keys, editor only |

No 9/10/11px text. No uppercase tracked labels. Allowed weights: 400, 500, 600, 700.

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
- **Minimum Touch Target**: `44px` height/width on all mobile interactive controls (`min-h-11`).
- **Focus Rings**: Accessible `focus-visible:ring-2 focus-visible:ring-blue-500/50`.
- **Reduced Motion**: Fallback `@media (prefers-reduced-motion: reduce)` disabling transforms globally.

---

## 6. Layout, Spacing & Surfaces

- **Page grid**: one marketing container, `max-width: 72rem`, horizontal padding 24px desktop / 16px mobile (`.section-shell`). Studio content sits inside the app shell with `p-4 md:p-6`.
- **Section rhythm**: 80px block padding desktop, 56px mobile (`.section-block`). No mixed `mb-16/mb-28` spacing between sections.
- **Spacing scale**: 4 / 8 / 12 / 16 / 24 / 32 / 48 / 64 / 80. Card padding 24px, compact rows 16px, grid gaps 16–24px.
- **Radii**: panels 12px (`rounded-xl`), controls 8px (`rounded-lg`), status chips 6px (`rounded-md`). No `rounded-2xl/3xl` cards.
- **Surfaces**: one fill (`bg-bg-card`) and one 1px border (`zinc-800/90`) per element. Never nest cards inside cards — use dividers or spacing. No box-shadows on content; only floating layers (dropdowns, modals) may use a border.
- **Primitives**: `.panel`, `.btn-primary` (the blue action button), `.btn-secondary`, `.btn-ghost` in `globals.css`. New UI should reuse these instead of ad-hoc button classes. All three primitives carry `focus-visible` blue rings and 44px min height.
- **States**: every async surface keeps loading, empty and error states; empty states explain the next action in one sentence plus one control.
- **Landing hero replica**: one framed `.panel` containing the real dashboard shell on a fixed 1440×900 (390×844) canvas, scaled to fit. The canvas is `inert` with a single `role="img"` — no hover affordance, no focusable links, no navigation from inside the preview.
