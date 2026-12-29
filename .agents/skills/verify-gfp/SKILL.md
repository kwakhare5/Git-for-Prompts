---
name: verify-gfp
description: Project-local verification and control skill for Git for Prompts (Next.js web studio + gitforprompts CLI). Use when driving real user journeys, checking local Postgres/build/CLI health, capturing proof artifacts, or running /maintain-verification-skill.
---

# Verify Git for Prompts (`verify-gfp`)

Use this skill to launch, health-check, drive, observe, and tear down **Git for Prompts** the way a real user does across both its web studio (`src/`) and local-first CLI (`packages/cli`).

For automated regression gates, pair with sibling skills:
- `.agents/skills/full-verify` — Vitest, ESLint, `tsc --noEmit`, `pnpm build`, and `playwright.prod.config.ts`.
- `.agents/skills/visual-verify` — 1440×900 and 390×844 layout/font/target checks with screenshots.

## Launch

### 1. Local PostgreSQL (required for web studio + DB tests)
Never point tests or local verification servers at a hosted/Neon database. `vitest.config.ts` and `playwright.prod.config.ts` enforce localhost-only URLs.

```powershell
docker compose up -d postgres
docker exec gfp-postgres pg_isready -U postgres -d git_for_prompts
```

Ready means `git_for_prompts` exists for role `postgres:postgres` and schema is pushed:
```powershell
$env:DATABASE_URL = 'postgresql://postgres:postgres@localhost:5432/git_for_prompts'
$env:DATABASE_URL_UNPOOLED = $env:DATABASE_URL
pnpm exec drizzle-kit push --force
```

### 2. Core package + Web studio (production build on `:3100`)
```powershell
pnpm --filter @gfp/core build
pnpm build
$env:DATABASE_URL = 'postgresql://postgres:postgres@localhost:5432/git_for_prompts'
$srv = Start-Process -FilePath 'pnpm.cmd' -ArgumentList 'exec','next','start','-p','3100' -PassThru -WindowStyle Hidden
```
Ready when `http://localhost:3100/` returns HTTP `200` and `/api/evals/run` responds `401` when unauthenticated (not `404`/`500`).

### 3. CLI (isolated per-drive temp directory)
Do **not** mutate the repo's real `.gitforprompts/bundles.db` during verification drives. Build once, then run each CLI drive inside a fresh temp directory:
```powershell
pnpm --filter @gfp/core build
pnpm --filter gitforprompts build
$tmp = Join-Path $env:TEMP ("gfp-verify-" + [guid]::NewGuid().ToString('N').Substring(0,8))
New-Item -ItemType Directory -Path $tmp | Out-Null
```

## Doctor

Run this read-only check before the first drive and after any surprising failure:

```powershell
# 1. Postgres reachable and accepting queries on local git_for_prompts
docker exec gfp-postgres psql -U postgres -d git_for_prompts -c "SELECT count(*) FROM prompts;"
# 2. Web server listening on :3100 (skip if CLI-only drive)
(Invoke-WebRequest -Uri 'http://localhost:3100' -UseBasicParsing -TimeoutSec 3).StatusCode
# 3. Core + CLI build artifacts present
Test-Path 'packages/core/dist/index.js'; Test-Path 'packages/cli/dist/index.js'
# 4. Offline smoke check passes
node --test studies/grocer/smoke.test.mjs
```

If any check fails, diagnose and fix the precondition before driving features.

## Drive

- **Web studio:** Use Playwright (`pnpm exec playwright test --config playwright.prod.config.ts --reporter=list`) or `.agents/skills/visual-verify/scripts/shoot.mjs`. Prefer ARIA labels, headings, and route paths (`/dashboard`, `/dashboard/new`, `/dashboard/prompts/<id>/{edit,diff,tests,compare,judge-check,bisect}`).
- **Clerk auth:** Read `E2E_TEST_EMAIL` and `E2E_TEST_PASSWORD` from `.env.local` (never print them). The `+clerk_test` dev account uses factor-two code `424242` (automated in `e2e/auth-helper.ts`).
- **CLI:** Invoke `node "<repo>\packages\cli\dist\index.js" <command>` with `Push-Location $tmp`. Use offline/synthetic fixtures unless the user explicitly authorizes live Groq/OpenRouter quota spend.
- **Isolation:** Two web servers cannot share port `3100`. Never double-drive the same `.gitforprompts/bundles.db` (the CLI enforces a single-writer lock).

## Evidence

Store proof artifacts under `.scratch/verify-gfp/` (gitignored; survives teardown):
- **Web:** Playwright output/traces or screenshots in `.scratch/visual/` + exact HTTP status and exit code.
- **CLI:** Command stdout/stderr transcript + exit code + resulting `list` / `history` / `diff` output.
- **Standards:** Exercise the real user path (no mocking project DBs or internal helpers). Verify side effects (rows inserted, versions incremented, files written) alongside visible UI output.

## Cleanup

Tear down only what this run started — never kill by process name:
```powershell
if ($srv -and -not $srv.HasExited) { Stop-Process -Id $srv.Id -Force -ErrorAction SilentlyContinue }
if ($tmp -and (Test-Path $tmp)) { Remove-Item -Recurse -Force $tmp }
```
Confirm `.scratch/verify-gfp/` (and any `.scratch/visual/` screenshots) still exist after cleanup. Leave `gfp-postgres` running only if the user expects it up; otherwise `docker compose stop postgres`.

## Helpers

- `node .agents/skills/full-verify/scripts/verify.mjs` — runs `pnpm test`, `pnpm lint`, `tsc --noEmit`, `pnpm build`, and `playwright.prod.config.ts` in sequence.
- `node .agents/skills/visual-verify/scripts/shoot.mjs --base http://localhost:3100 --out .scratch/visual` — captures 1440×900 and 390×844 screenshots and checks h1, overflow, touch targets, min font size, fonts, and uppercase tracking.
- `node --test studies/grocer/smoke.test.mjs` — offline smoke harness tests for `studies/grocer/smoke.mjs` (`4/4` tests, 0 API calls).

## Feature Map

See [`features/README.md`](features/README.md). Keep it honest with `/maintain-verification-skill`.
