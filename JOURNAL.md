# Product Journal

A chronological, append-only record of real product work and its evidence. Earlier entries (Aug–Oct 2026) remain in git history.

---

## How to maintain this journal

At the end of a session with meaningful changes:

1. Read the current `JOURNAL.md`.
2. Use at most one heading per project per calendar date:
   `### [Project - short factual summary] YYYY-MM-DD`
3. If today's project heading exists, merge new facts into it. Do not create a second heading for the same project and date.
4. Keep exact metrics and their context. Never round up or convert local/test evidence into production claims.
5. Record one or more atomic work cards. A large session may have several cards because it may contain several independent tensions.
6. Keep commit hashes and paths only in `Engineering references`. They are not tweet copy.
7. Do not add a `Vibe` field.

---

## Entry schema

```markdown
### [Project - short factual summary] YYYY-MM-DD

#### Work card 1: [one tension]
- **Problem / tension:** What broke, surprised you, stayed ambiguous, or forced a decision?
- **Change / decision:** What one or two changes caused the result? Write in plain English first.
- **Proof:** Exact test result, metric, screenshot path, demo path, benchmark, user-visible behavior, or before/after result.
- **Still broken / unproven:** What remains risky, disabled, unmeasured, local-only, synthetic-only, or not replay-proven?
- **Metric context:** Environment, denominator/sample size, time window, baseline, excluded cases, and whether reproduced. Use `N/A` when there is no metric.
- **Question (optional):** One real question whose answer could change the product.
- **Trial-ready flow (optional):** The one flow a relevant person can try and the feedback needed.
- **Engineering references:** Commit hash, issue, file, test command, or internal link. Keep these out of public copy unless specifically needed.
```

---

## Log entries

### [Git for Prompts - Neon cutover, code untangle & anti-slop pass] 2026-12-06

- **Problem:** The hosted database still referenced a dead Supabase project, the code carried dead modules and duplicated API/page logic, and marketing copy claimed offline and dual-model behavior the app does not have.
- **Change:** Wired Neon production with a pooled app URL and direct migration URL, pushed the Drizzle schema, merged the code-untangle and website-unslop branches, removed dead validations/barrels and duplicated request logic, removed fake demo metrics, deleted Supabase env/workflow/docs traces, `launch-video/`, and `skills-lock.json`.
- **Proof:** `pnpm test` 150/150, `pnpm lint` clean, `pnpm build` passed; Neon pooled smoke proved prepared statements, transactions, advisory locks and rollback; live production API returned a seeded prompt and version with HTTP 200.
- **Still broken:** The old Supabase host no longer resolves, so no source data could be copied from it. The old project ref has nothing left to delete.

#### Work card: Independent review fixes
- **Problem / tension:** Test suite inherited hosted Neon `DATABASE_URL` from `.env.local`; two minor behavior drifts and stale copy remained.
- **Change / decision:** Pinned Vitest to local PostgreSQL refusing non-local hosts, restored API-only 100k content cap and `version.created` webhook event, reused `loadPromptPage`, and added pooled-migration guard to `drizzle.config.ts`.
- **Proof:** `pnpm test` 150/150 against local Postgres; non-local host aborts Vitest at config load; `pnpm lint` and `pnpm build` passed.
- **Engineering references:** Commit `338907c`, `vitest.config.ts`, `src/lib/validations.ts`, `drizzle.config.ts`.

#### Work card: Portfolio scope — public-product surfaces removed
- **Problem / tension:** The project was framed as a public SaaS while the actual goal is a resume/portfolio demo.
- **Change / decision:** Removed `/privacy`, `/contact`, `/developers`, `public/llms*.txt`, `public/.well-known/mcp.json`, and `/api/v1/mcp`; kept the core web studio and CLI.
- **Proof:** `pnpm test`, `pnpm lint`, `tsc --noEmit`, `pnpm build`, and production Playwright `8/8` passed against local Postgres.

### [Git for Prompts — Cleanup, Neutral Dark Palette, Auth Navbar & Landing Polish] 2026-12-07

#### Work card: Disk/repo cleanup, neutral charcoal palette, red/purple semantic alignment, Clerk-aware navbar & hero spacing
- **Problem / tension:** Legacy artifacts remained alongside mismatched dark tokens, bright `#2563eb` primary accents, pink failure/WORSE badges, and duplicated navbar actions.
- **Change / decision:** Rescued `studies/` and deleted leftovers; unified dark surfaces onto neutral charcoal stops (`#09090b` / `#111113` / `#18181b`) with muted steel-blue (`#284370`) primary actions; moved failure/WORSE/weak-judge/culprit badges to red; mounted `<ClerkProvider>` at root layout.
- **Proof:** `verify.mjs` exited `0` (`pnpm test` 27 files / 277 tests, `pnpm lint`, `tsc --noEmit`, `pnpm build`, `8/8` Playwright prod E2E); `visual-verify` exited `0` (`20` captures, `0` violations).
- **Engineering references:** `src/app/layout.tsx`, `src/components/website/Navbar.tsx`, `src/app/globals.css`, `DESIGN.md`.

### [Git for Prompts - Evaluation reliability and Grocer smoke check] 2026-12-12

#### Work card: Make decisive verdicts and model budgets auditable
- **Problem / tension** — Sparse comparisons could look decisive, quota failures could stall resumes, and the previous Grocer study was expensive to rerun.
- **Change / decision** — Share model matching and retry rules in CLI and Web. Require sufficient paired coverage, stop bisect on uncertainty, blind human labeling, and preserve both study datasets with a separate cheap Grocer smoke runner.
- **Proof** — 294 Vitest tests, lint, TypeScript, production build, eight production browser tests, and four offline smoke tests passed. The 20-call dev smoke found the planted reorder regression in v9 with zero judge calls.
- **Engineering references** — `docs/f8-study.md`, `studies/grocer/README.md`.

#### Work card: Preserve newer CLI writes when a reader closes
- **Problem / tension** — Closing a read-only adapter re-exported its old SQLite snapshot and erased a newer save.
- **Change / decision** — Initialize a new database at open with exclusive creation. Closing an existing adapter releases it without flushing a snapshot.
- **Proof** — Stale-reader regression failed before the fix and passed afterward; 90 CLI tests, ESLint, TypeScript, and CLI build passed.

#### Work card: Protect local prompt history from overlapping writes
- **Problem / tension** — A paused CLI push overwrote a version that another command had reported saving.
- **Change / decision** — Mutating commands claim the project before opening SQLite; each save replaces the snapshot atomically.
- **Proof** — Subprocess and SQLite tests verified competing writes, concurrent reads, dead-PID lock recovery, and atomic replacement.

#### Work card: Prevent overlapping web evaluations
- **Problem / tension** — Simultaneous requests for one prompt could schedule the same evaluation work.
- **Change / decision** — Claim a prompt-scoped lease before planning Run, Compare, Bisect, and Judge Check. Reject overlapping requests and preserve saved attempts for retries.
- **Proof** — Disposable PostgreSQL route tests cover overlap, separate prompts, expiry, cancellation, and resume.

### [Git for Prompts - Evaluation evidence review] 2026-12-13

#### Work card: Clarify study evidence and recovery
- **Problem / tension** — Study descriptions needed clearer evidence limits, and a reused process ID could leave a CLI writer lock blocking work.
- **Change / decision** — Align study descriptions with recorded results, show the lock marker in the CLI error, and document safe manual recovery.
- **Proof** — Reused-PID CLI test and PostgreSQL deletion-deadlock regression both pass.

#### Work card: Allow deletion before the first version
- **Problem / tension** — A newly created prompt had no delete control until its first version was saved.
- **Change / decision** — Share the existing confirmed delete action between empty prompts and the version timeline.
- **Proof** — 9 production browser tests, 306 unit/integration tests, lint, typecheck, and build passed.

#### Work card: Audit project information and evaluation authentication
- **Problem / tension** — Documentation claims had drifted from the source CLI and recorded study data. Signed-in evaluation requests were rejected before reaching validation.
- **Change / decision** — Align project documentation and CLI setup with the current source and evidence. Route evaluation requests through Clerk middleware.
- **Proof** — Auth regression reproduced a 401 before the fix; afterward 306 Vitest tests, lint, typecheck, production build, and 10 authenticated browser tests passed against local PostgreSQL.
