# Editor & diff

## Sub-features
- Monaco-based prompt bundle editor (`/dashboard/prompts/[id]/edit`) with prompt text and model config tabs (`bundle-prompt-tab.tsx`, `bundle-model-tab.tsx`).
- Immutable version creation (`v1`, `v2`, ...) with commit messages and advisory-locked sequential numbering.
- Version history timeline (`version-history.tsx`) and restore-as-new-version flow.
- Side-by-side Monaco diff viewer (`/dashboard/prompts/[id]/diff`) with version selector (`diff-version-selector.tsx`) and added/removed line counts.

## How to get to it (user POV)
- Open a prompt from `/dashboard`.
- Click **2. Editor** in `PromptSubnav` to edit and save a new version.
- Click **3. Diff** in `PromptSubnav` to compare any two saved versions.

## Driving it with Playwright
- Covered in `e2e/dashboard.spec.ts` (saves v1 and verifies it appears in the timeline) and `src/lib/__tests__/concurrency.test.ts` (10/50/100 concurrent version saves against local Postgres).
- For diff inspection, create two versions with a single-line change, navigate to `/dashboard/prompts/[id]/diff`, and confirm `+1 line added` / `−1 line removed` renders.

## Gotchas
- Monaco theme sync (`src/lib/monaco-theme.ts`) waits for mount state to avoid theme flicker on initial render.
- Variable interpolation enforces `Object.hasOwn()` + `typeof === 'string'` to prevent prototype leakage (`packages/core/src/variables.ts`).
