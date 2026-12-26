# Dashboard & prompts

## Sub-features
- Dashboard overview strip (`DashboardOverview`) showing pass rate, judge kappa, held-out runs, and token totals across the signed-in user's prompts.
- Prompt repositories list (`PromptRepositoriesList` + `prompt-repo-parts.tsx`) with table/grid views, search, and column sorting.
- Create prompt flow (`/dashboard/new`) and delete prompt flow (both before v1 is saved and from version timeline) with native confirmation.
- Prompt overview (`/dashboard/prompts/[id]`) with 7-tab `PromptSubnav`.

## How to get to it (user POV)
- Sign in and land on `/dashboard`.
- Click **Create prompt** (or visit `/dashboard/new`), submit a name and optional description.
- Return to `/dashboard` to see the prompt listed, open it, or delete it.

## Driving it with Playwright
- Run `pnpm exec playwright test --config playwright.prod.config.ts e2e/dashboard.spec.ts`.
- Verify both lifecycle specs: deleting a prompt before its first version is saved, creating a prompt, saving v1, confirming it appears on `/dashboard`, and deleting it as cleanup.
- Confirm DB side effects in local Postgres (`SELECT name FROM prompts;`) only if debugging a failure.

## Gotchas
- Every DB query must be scoped by `ownerId` from `getAuthUserId()` (`src/db/queries/`).
- Intermittent Next.js log warning `Error: The destination stream closed early. digest: '3294669963'` can appear once during repeated dashboard navigation in `next start`; tests still pass.
- `visual-verify` skips prompt detail tabs if the test user has zero prompts on `/dashboard` after cleanup.
