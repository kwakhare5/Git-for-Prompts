---
name: visual-verify
description: Use when a UI change in Git for Prompts needs proof — measure every route at 1440 and 390 widths and back each claim with one number plus a screenshot.
---

# Visual verification (Git for Prompts)

Prove the UI with measured evidence, not adjectives. Use after any UI change, before
saying it "looks right".

## The rule

Every claim needs one measured number plus a screenshot that shows it. Quote the number
(e.g. "scrollWidth 1440 = innerWidth 1440", "one h1", "smallest control 44px"). If a check
did not run, say it did not run.

## Routes (all of them, both widths)

`/`, `/sign-in`, `/sign-up`, `/dashboard`, `/dashboard/new`, `/dashboard/api-keys`, plus the prompt
studio routes (`/dashboard/prompts/<id>`, `/edit`, `/diff`, `/tests`, `/compare`, `/judge-check`,
`/bisect`) when signed in (`shoot.mjs` captures the core routes and studio eval tabs).

Widths: **1440x900** desktop and **390x844** mobile, full-page screenshots.

## Checks per route and width

1. **One visible h1.** Exactly one `<h1>` is visible on the page.
2. **No horizontal overflow.** `document.documentElement.scrollWidth <= window.innerWidth`.
3. **Interactive target sizing.** Every visible interactive control (links, buttons, inputs,
   selects, textareas, `[role=button|link|tab|checkbox|switch]`) is at least **44px** tall
   on `390x844` mobile and at least **24px** tall (WCAG 2.2 AA SC 2.5.8) on `1440x900` desktop.
4. **No text under 12px.** Computed `font-size` of every visible text element is >= 12px
   (DESIGN.md §3: no 9/10/11px text).
5. **Fonts.** Body/UI text renders Plus Jakarta Sans; display headings (`.type-display`,
   `.type-h1`, `.type-h2`, `.font-serif`) render Instrument Serif; system mono appears only
   inside `code`/`pre`/API keys/Monaco. Studio page titles (`.type-page-title`) are sans by design.
6. **No uppercase-tracked labels.** No visible UI text with `text-transform: uppercase` and a
   positive `letter-spacing` (DESIGN.md §3: sentence case, no tracking).

## Script

```bash
node .agents/skills/visual-verify/scripts/shoot.mjs \
  --base http://localhost:3100 --out .scratch/visual
```

- `--base` defaults to `http://localhost:3100` (the prod build served by `next start`,
  see the full-verify skill). Any running server works.
- `--out` defaults to `.scratch/visual`; screenshots are ignored by git.
- Signs in through the real Clerk test user only when `E2E_TEST_EMAIL` / `E2E_TEST_PASSWORD`
  exist in `.env.local` (same flow as `e2e/dashboard.spec.ts`, factor-two code `424242`).
  Credentials are never printed. `--no-auth` forces an anonymous run.
- Without a session, `/dashboard*` routes redirect to sign-in; the script marks them
  `skipped` instead of screenshotting the wrong page.
- Prints one JSON report to stdout (route, width, screenshot path, h1 count, scrollWidth vs
  innerWidth, violations) and exits non-zero when any violation exists.

## Reporting

- Attach or cite the screenshot paths from the JSON report.
- Quote each measured number next to the claim it supports.
- List skipped routes with the reason (redirected to sign-in, no prompt found for the detail flow).
- Fix violations and rerun; do not describe a run that did not happen.
