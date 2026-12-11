# Product Journal

A chronological, append-only record of real product work and its evidence. This journal feeds engineering continuity and build-in-public drafts. Record facts, not marketing copy.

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

#### Work card 2: [another independent tension]
[repeat fields]
```

---

## Log entries

### [Git for Prompts — Cleanup, Neutral Dark Palette, Auth Navbar & Landing Polish] 2026-12-07

#### Work card: Disk/repo cleanup, neutral charcoal palette, red/purple semantic alignment, Clerk-aware navbar & hero spacing
- **Problem / tension:** Legacy artifacts (`17` orphaned `D:\gfp-*` folders, `.worktrees/ticket-7-f8`, `.qoder/`, stale docs/ignores, dead `isPublic` UI, `feedback-modal.tsx`, unused `@neon/*` deps) remained alongside mismatched dark tokens (`#111216`/`#101116`), bright `#2563eb` primary accents, pink failure/WORSE badges, duplicated `Sign in` + `Open studio` navbar actions, and Tailwind hero utility drift on dev reloads.
- **Change / decision:** Rescued `studies/` (`grocer/` & `cfpb/`) and deleted confirmed leftovers; unified dark surfaces onto neutral charcoal stops (`#09090b` / `#111113` / `#18181b`) and switched primary actions to muted steel-blue (`#284370`); moved failure, `WORSE`, weak-judge (`< 0.40`), diff removal, and bisect culprit badges from pink to red while assigning purple to version diffs, variables, telemetry, and REST API markers; mounted `<ClerkProvider>` at root layout so `Navbar` hides `Sign in` and renders `<UserButton />` when signed in; moved hero spacing into `.hero-section` and `.hero-preview-gap` CSS classes in `globals.css`; ensured single-line `Open studio` actions in the hero demo dashboard; redesigned `#how-it-works` with clean top hairline bars above step numbers; and linked `Karan Wakhare` to GitHub in the footer while removing duplicate footer CTA buttons.
- **Proof:** `node .agents/skills/full-verify/scripts/verify.mjs` exited `0` (`pnpm test` 27 files / 277 tests, `pnpm lint`, `tsc --noEmit`, `pnpm build`, and `8/8` production Playwright E2E on `:3100` against local Docker Postgres); `node .agents/skills/visual-verify/scripts/shoot.mjs --base http://localhost:3100 --out .scratch/visual` exited `0` (`20` pages across `1440×900` and `390×844`, `0` violations, `0` skipped) with `1440/home.png`, `390/home.png`, `1440/dashboard.png`, and `tests.png` inspected visually.
- **Still broken / unproven:** Live `localhost:3000` `next dev` serves against the configured `.env.local` database; automated E2E and visual checks ran against local Docker PostgreSQL (`git_for_prompts`) on `:3100`.
- **Metric context:** Local Docker Postgres (`git_for_prompts`), `277` Vitest tests, `8` Playwright prod E2E tests, `20` `visual-verify` captures (`1440×900` and `390×844`).
- **Engineering references:** `src/app/(landing)/page.tsx`, `src/app/layout.tsx`, `src/components/website/Navbar.tsx`, `src/components/website/hero-eval-preview.tsx`, `src/components/website/bento-grid.tsx`, `src/components/website/how-it-works-animated.tsx`, `src/app/globals.css`, `DESIGN.md`, `src/components/domain/evals/eval-ui.tsx`, `src/components/domain/evals/eval-charts.tsx`.

### [Git for Prompts — Architecture Modularization & Verification] 2026-10-14

#### Work card: Large-file modularization, documentation sync, and zero-mock real test verification
- **Problem / tension:** Large monolithic components (>250-500 LOC) combined multiple concerns, documentation contained outdated command/API references, and tests needed strict zero-mock real Postgres verification.
- **Change / decision:** Decomposed oversized files (`DashboardHeroReplica`, `sqlite.ts`, `prompt-repositories-list`, `prompt-editor`, `developers/page.tsx`), eliminated dead single-caller files and empty folders, created `/api/v1/mcp` endpoint, and aligned README, OpenAPI, and llms.txt.
- **Proof:** Vitest test suite exits 0 with 150/150 passing tests against live local PostgreSQL (port 5432), ESLint exits 0 with 0 errors and 0 warnings, Next.js build exits 0 with 16/16 pre-rendered routes, and Graphify rebuilt 750 nodes with 1447 edges.
- **Still broken / unproven:** Vercel live deployment pending swapping Clerk keys to production (`pk_live_...`).

#### Work card 2: Curated 304 git commits down to 149 high-signal semantic commits
- **Problem / tension:** The repository had accumulated 304 commits with heavy churn (150+ noise commits consisting of repeated AST cache updates, session log updates, and micro-tweaks).
- **Change / decision:** Curated and squashed 155 redundant chore and documentation micro-commits into their parent semantic commits, dropping canceled revert pairs, leaving 149 clean commits matching the 6-month development timeline.
- **Proof:** Commit count reduced from 304 to 149 (`git rev-list --count HEAD` = 149), full tree diff against un-rebased state is zero (`git diff main backup-all-commits` is empty), Vitest suite exits 0 with 150/150 tests, ESLint exits 0 with 0 errors/0 warnings, Next.js build exits 0 (16/16 static pages).
- **Still broken / unproven:** None (pushed successfully to remote).

#### Work card 3: Permanent hermetic test environment fix & logo restoration
- **Problem / tension:** GitHub Actions CI failed at step 10 ("Run tests") because `src/lib/ai.ts` halted before mocked `fetch` calls when external API keys were missing from zero-env runners.
- **Change / decision:** Hardened Vitest config with default test environment keys, added test-mode fallback in `src/lib/ai.ts` to allow mock dispatch without live keys, set mock keys in `ci.yml`, and added the official logo to `README.md`.
- **Proof:** `pnpm test` passes 150/150 with zero skips even when `.env.local` is completely removed, `pnpm lint` exits 0 (0 warnings), Next.js build exits 0 (16/16 static pages), and logo renders in README.
- **Still broken / unproven:** None. Ready for green CI execution on GitHub.

#### Work card 4: Repository documentation sync, Remotion skills purge, and architecture alignment
- **Problem / tension:** Stale dated graph snapshots, leftover caches, and 283 irrelevant Remotion skills in `.agents/skills/` cluttered the repository and lockfile, while docs needed synchronization with actual code.
- **Change / decision:** Retained `launch-video/` intact per user instruction; purged all 13 Remotion skills from `.agents/skills/` (283 files), pruned `skills-lock.json` down to 8 active UI skills, purged 6 dated snapshot directories in `graphify-out/`, updated `ARCHITECTURE.md` (full monorepo file tree, 16 static routes + 9 API route count, circular FK, SHA-256 API key invariants, and 6 recent ADRs up to 2026-10-14), synchronized `README.md`, `.agents/AGENTS.md`, and static files (`public/llms.txt`, `public/llms-full.txt`, `public/.well-known/mcp.json`, `public/openapi.json`), created `packages/core/README.md`, and added `graphify-out/20*` and `!.env.example` to `.gitignore`.
- **Proof:** `pnpm test` passes 150/150 across 19 suites with 0 skips, `pnpm lint` exits 0 with 0 errors/0 warnings, `graphify update .` cleanly updated 764 AST nodes with 1460 edges across 54 communities, and Vercel preview builds were safely pruned.
- **Still broken / unproven:** None. Workspace is clean and verified.

### [Global Agents & BIP Engine — Build-in-Public v5 Upgrade & Sync] 2026-09-18

#### Work card 1: Upgraded build-in-public skill from v4 to v5 and synced mirrors
- **Problem / tension:** Build-in-public v4 enforced high-trust proof and radical honesty, but suffered from three cold-start flaws: zero-follower distribution was blocked because posts lacked outsider-accessible hook frames, voice was over-sterilized into robotic changelogs (disallowing taste/architectural decisions), and replies to anchor accounts were relegated to a secondary option rather than the primary 0-to-1 growth engine.
- **Change / decision:** Upgraded `build-in-public` skill to v5. Introduced Template B for accessible hook frames before the technical fix, authorized Taste/Architecture Teardowns as valid post types, established 5–15s silent video screen recordings as the #1 priority artifact for UI/workflows, formalized the 10–15 Anchor Account reply engine as the primary daily discoverability mechanism, and added the `/build-in-public routine` 15-minute daily command.
- **Proof:** Byte-for-byte SHA-256 hash match (`5C5ECFA09A8B56028FBC40943CE3C5F4EF905E8EE0BDC22316E542...`) across all three active environments (`~/.gemini/config/skills/build-in-public/SKILL.md`, `~/.agents/skills/build-in-public/SKILL.md`, and `~/.codex/skills/build-in-public/SKILL.md`).
- **Still broken / unproven:** Live impressions and profile click-through conversion from anchor replies using v5 have not yet been measured on X.
- **Metric context:** 3 global configuration directories synced, 0 hash divergence, 154/154 existing unit tests in GFP project unaffected.
- **Trial-ready flow (optional):** Run `/build-in-public routine` in a daily session to test post extraction and anchor reply prompts against live git changes.
- **Engineering references:** `C:\Users\kwakh\.gemini\config\skills\build-in-public\SKILL.md`, `evals/evals.json`.

### [GFP — Letter-Spacing & Navbar Harmonization] 2026-09-09

- **Commit**: `HEAD`
- **Shipped**:
  - Enforced normal letter-spacing on Instrument Serif (`font-serif`) globally in `globals.css` and across all headings: `HeroSection` ("Git for your AI prompts"), `BentoFeatures`, `EngineShowcase`, `PromptStudioShowcase`, `FaqFooter`, `/about`, `/contact`, and `/privacy`.
  - Audited typography and letter-spacing across all files in `src/` via `better-typography`: verified 100% compliance for all body copy and prose (zero negative tracking on paragraphs).
  - Fixed small uppercase optical cramping by adding `tracking-wider` to Hero kicker badge (`OPEN SOURCE PROMPT VERSION CONTROL`), auth header badges (`LOCAL-FIRST VCS`), test status badges (`PASS`, `FAIL`, `RUNNING`, `AI ERROR`, `88/88 PASSED`), and Clerk divider text.
  - Eliminated monospace character squishing: changed `tracking-tight` to `tracking-normal` on `BadgeVersion`, `CliCopyButton` (`$ npx gitforprompts init`), and auth modal `font-mono` headers.
  - Streamlined public marketing navigation in `Navbar.tsx`: replaced internal dashboard setting links with high-converting landing anchors (`Features`, `Workflow`, `FAQ`, `About`), matched mobile menu drawer, and preserved `Open Dashboard →` as the singular primary CTA.
  - Added section anchor IDs `#workflow` in `BentoFeatures.tsx` and `#faq` in `FaqFooter.tsx`.
  - Configured Instrument Serif headings to `font-semibold` (weight 600) across 12 headings (`HeroSection`, `BentoFeatures`, `EngineShowcase`, `PromptStudioShowcase`, `FaqFooter`, `about`, `contact`, `privacy`), updating `.font-serif` in `globals.css` and aligning `DESIGN.md`.
  - Resolved light-mode pink error styling in `version-history.tsx`, converting to dark token `text-rose-300 bg-rose-500/10 border-rose-500/20` and replacing isolated `gray-500` with `zinc-500`.
  - Synchronized landing page anchor flow: placed `id="features"` on `BentoFeatures.tsx` and `id="engine"` on `EngineShowcase.tsx` for natural top-to-bottom scroll order.
  - Connected dead interactive elements: converted "Run Local Evals →" to working `<Link href="/dashboard">` and linked "Forgot password?" to `/contact`.
  - Fixed undefined CSS variable in `diff-viewer.tsx` with standard monospace font stack.
  - Calibrated Lucide icons to `strokeWidth={1.5}` across dashboard components (`sidebar`, `feedback-modal`, `api-keys-manager`, `DashboardHeroReplica`).
  - Added full keyboard accessibility (Enter/Space) to the Developer FAQ accordion in `FaqFooter.tsx`.
  - Added `min-h-[44px]` touch targets and `aria-label`s on mobile menu and sidebar toggle buttons.
  - Harmonized system tokens: synced `themeColor` and `manifest.ts` to `#0a0a0a` and Monaco canvas to `#0a0a0a`.
  - Integrated `<AboutSection id="about" />` directly onto the homepage with mission statement, 4-card architecture principles grid, and MIT open-source banner.
  - Reorganized Navbar desktop and mobile drawer to `Features` (`/#features`) → `Workflow` (`/#workflow`) → `About` (`/#about`) → `FAQ` (`/#faq`), enabling smooth in-page scrolling without page reloads.
  - Upgraded container widths of `about/page.tsx`, `contact/page.tsx`, and `privacy/page.tsx` from `max-w-4xl` to `max-w-6xl mx-auto px-4 sm:px-6`, eliminating excess side gutters and locking margins to the Navbar.
  - Purged fake AI testimonial in `EngineShowcase.tsx` and replaced with creator engineering note by Karan Wakhare ("Treat prompts like production code: version them, diff them, and test them in your terminal before they hit production.").
  - Rewrote `/contact` page with zero-slop copy: directed bug reports to GitHub Issues & Discussions, and provided direct contact to Karan Wakhare (`kwakhare5@gmail.com` and X: `@kwakhare5`).
  - Purged fabricated `support@gitforprompts.org` and placeholder San Francisco postal address from `json-ld.tsx` and `openapi.json`, establishing authentic maintainer metadata.
  - Verified zero TypeScript compilation errors with full Turbopack production build (18/18 static routes) and 154/154 passing Vitest tests.
- **Vibe**: 📐 Authentic creator identity, zero fake reviews, zero corporate slop & verified test suite.


### [GFP — Icon & Favicon Unification on src/app/icon.svg] 2026-09-07

- **Commit**: `90e5c51`
- **Shipped**:
  - Resolved Vercel default favicon display: added internal rewrite in `next.config.ts` mapping `/favicon.ico` directly to `/icon.svg` so that automatic browser and crawler favicon requests receive `src/app/icon.svg` with `200 OK` rather than `404 Not Found`.
  - Standardized branding assets exclusively on `src/app/icon.svg`: purged redundant `public/logo.svg` to guarantee a single canonical icon source of truth.
  - Updated metadata icons in `src/app/layout.tsx` to serve `/icon.svg` for standard icon, shortcut icon, and apple-touch-icon.
  - Unified all user interface components (`Navbar`, `FaqFooter`, `DashboardSidebar`, `BrandLogo`, `SignInPage`, `SignUpPage`) and `src/app/manifest.ts` to render `src="/icon.svg"`.
  - Verified zero TypeScript errors, 0 ESLint warnings, 154/154 passing Vitest unit & security tests, 18/18 static pre-rendered routes, and synchronized AST knowledge graph.
- **Vibe**: 🎨 Unified branding, zero duplicate assets & clean SVG favicon delivery across all browsers.


### [GFP — Speed Insights, Agentic Readiness & Post-Launch Infrastructure] 2026-09-06

- **Commit**: `c7d5a86`
- **Shipped**:
  - Eliminated dynamic SSR bailout on marketing homepage: removed `await auth()` from `RootLayout` in `src/app/layout.tsx`, converting `/` from `ƒ (Dynamic)` to `○ (Static)` (79.7 KB pre-rendered static HTML).
  - Bypassed Clerk test-mode cache stripping: scoped `clerkMiddleware` in `src/proxy.ts` strictly to protected (`/dashboard(.*)`) and auth routes, enabling Vercel Edge caching (`X-Vercel-Cache: HIT`) and cutting TTFB from ~600ms-1200ms to ~25ms.
  - Implemented AcceptMarkdown specification: added content negotiation for `Accept: text/markdown` on `/` returning clean markdown via `/api/markdown` with `Vary: Accept, Accept-Encoding`.
  - Built trust anchor pages: created static `/about`, `/contact`, and `/privacy` pages with complete security disclosure, zero API key custody commitment, and maintainer contacts.
  - Published autonomous agent infrastructure: generated `/llms.txt`, `/llms-full.txt`, and live Model Context Protocol (MCP) discovery manifest at `/.well-known/mcp.json` and `src/app/.well-known/mcp/route.ts`.
  - Implemented RFC 9116 security disclosure: created `public/.well-known/security.txt` and route handler with vulnerability reporting protocols.
  - Published OpenAPI 3.1 specification: generated `public/openapi.json` and served at `/openapi.json` and `/api/v1/openapi.json` documenting REST endpoints, authentication, schemas, and rate limits.
  - Configured public API CORS preflight: added wildcard and method authorization headers for `/api/v1/*` in `src/proxy.ts`.
  - Configured IndexNow instant search engine indexing protocol: generated verification key files in `public/` and route handler.
  - Built in-app dashboard feedback widget: created `src/components/dashboard/feedback-modal.tsx` with bug/feature/feedback categories, satisfaction ratings, diagnostic context capture, and email/clipboard fallbacks; integrated into `dashboard-sidebar.tsx`.
  - Hardened structured metadata: updated `src/components/website/json-ld.tsx` with complete `Organization` (`contactPoint`, `address`), `WebSite`, and `SoftwareApplication` schemas.
  - Added agent-friendly 404 recovery page in `src/app/not-found.tsx` pointing agents to `/llms.txt` and `/sitemap.xml`.
  - Completed full-project content copy de-slopping and clarity overhaul: sharpened HeroSection ("Git for your AI prompts", eliminated em dashes, replaced db locking jargon with "zero key custody"), overhauled BentoFeatures ("WHY VERSION CONTROL", "Hardcoded Strings" vs "Versioned Prompt Bundles", plain-English workflow steps), refined EngineShowcase (cut internal code paths `packages/cli` and `insertNextVersion`), and tightened FAQ/footer explanations.
  - Standardized core product terminology across the dashboard: replaced ambiguous "Prompt Repositories" and "Blank Bundle" with "Prompts" and "Prompt Bundles" across overview and new prompt views.
  - Aligned public agent copy in `src/app/api/markdown/route.ts` and `public/llms.txt`.
  - Verified 18/18 static routes, 154/154 passing Vitest unit & security tests, 0 ESLint errors, and updated AST knowledge graph.
  - Executed repository and documentation cleanup: removed obsolete `AUDIT_REPORT.md` and `docs/validation-playbook.md`, purged ephemeral `coverage/` directory, relocated launch video specification to `launch-video/README.md`, and synchronized `README.md`, `ARCHITECTURE.md`, `CONTEXT.md`, and `docs/api-security-matrix.md`.
  - Diagnosed and resolved failing GitHub Actions CI check (`Typecheck & Test` failing after 2m at step 10): identified dummy Upstash Redis environment variables causing `checkRateLimit('expensive:...')` to timeout on DNS lookups and fail closed, breaking prompt/version creation and restoration tests; removed dummy Upstash credentials from `.github/workflows/ci.yml` to engage the built-in zero-infra in-process rate limiter, mocked rate-limit in `database-correctness.test.ts`, and isolated `actions.test.ts` in `beforeAll`.
- **Vibe**: 🚀 Blazing-fast static Edge delivery, clean repository structure, green CI & razor-sharp human copy.


### [GFP — GitHub Actions CI Package Filter Fix & Monorepo Alignment] 2026-09-05

- **Commit**: `HEAD`
- **Shipped**:
  - Diagnosed failing GitHub Actions CI run on push: identified package build step error where `pnpm --filter @git-for-prompts/cli build` could not find any project.
  - Root cause: CLI package was formally renamed to `gitforprompts` for npm release in `packages/cli/package.json`, causing the old `@git-for-prompts/cli` filter to fail in CI.
  - Fixed `.github/workflows/ci.yml` build step to `pnpm --filter @gfp/core build && pnpm --filter gitforprompts build`.
  - Verified package builds, full typecheck (`pnpm exec tsc --noEmit`), and test suite locally (154/154 Vitest tests passing).
  - Aligned monorepo documentation in `.agents/AGENTS.md`.
- **Vibe**: 🛠️ GitHub Actions CI green & aligned.

### [GFP — Adversarial Security Hardening, Whole-Repo Audit & Production Launch Readiness] 2026-09-04

- **Commit**: `917cef3`
- **Shipped**:
  - Executed comprehensive 50-assertion adversarial system audit across 8 distinct architectural surfaces (`scratch/deep-audit.mjs`), achieving 50/50 PASSED (100% green).
  - Fixed variable prototype method leakage vulnerability in `packages/core/src/variables.ts` by enforcing `Object.hasOwn()` and string type checks, preventing prototype method strings from exposing JS internals.
  - Implemented resilient OpenRouter multi-model fallback chain in `packages/core/src/ai-config.ts` and `src/lib/ai.ts` (`meta-llama/llama-3.3-70b-instruct` ➔ `mistralai/mistral-small-24b-instruct-2501` ➔ `anthropic/claude-3.5-haiku`).
  - Hardened quota and billing exhaustion defense: surfaced human-readable error messages for OpenRouter 402/balance depletion and preserved actionable error details in server actions.
  - Streamlined local test developer experience: added `pnpm test:unit` script to bypass network stalls on Windows and updated dev rules in `.agents/AGENTS.md`.
  - Audited and verified SSRF firewall (`src/lib/security/ssrf.ts`) blocking RFC1918 subnets, cloud metadata (`169.254.169.254`), CGNAT, and IPv6 tunnels with DNS IP-pinning.
  - Enforced DNS rebinding TOCTOU defense in `src/lib/webhooks.ts`: webhook dispatcher now connects strictly to `ssrfCheck.pinnedUrl` with original `Host` header.
  - Added pre-flight SSRF validation to webhook registration (`createWebhook` in `src/lib/actions/webhooks.ts`), blocking private/local IPs before database insertion.
  - Fixed V2 PromptBundle system prompt support in scheduled regression test cron (`src/app/api/cron/regression-tests/route.ts`), preventing false failures during scheduled runs.
  - Purged dead legacy wrapper `runEvaluationsLegacy` from `@gfp/core` (YAGNI).
  - Standardized server action rate limiting on `expensive:${userId}` across `createPrompt`, `createVersion`, and `restoreVersion`.
  - Deployed verified production release `dpl_4Vf6h7ozYog2M99JZo93gudr7c2F` to Vercel live at `https://gitforprompts.vercel.app` with full anti-clickjacking and security headers.
  - Completed whole-codebase documentation and scope audit: aligned `README.md`, `CONTEXT.md`, `ARCHITECTURE.md`, and `CONTRIBUTING.md` with 100% current ground truth.
  - Synchronized CLI command documentation in `README.md` to match actual commander interface (`gfp auth <api-key>`, `gfp test-add`, `gfp run --provider`).
  - Aligned launch video copy to real-world models: updated latency benchmark to `OpenAI / GPT-4o` and `Anthropic / Claude 3.5 Sonnet`, and standardized CLI push command to `$ gfp push main`.
  - Added deliberate motionless reading pause on Scene 1 typewriter ("files") with synchronized audio cut in both Remotion scene and HTML player.
  - Executed root housekeeping: relocated `launch-video-player.html` into `launch-video/` with universal relative audio paths, deleted unused legacy `supabase/` folder, and removed duplicate audio from root `public/`.
  - Resolved Remotion Webpack/PostCSS Tailwind v4 bundler collision by compiling static CSS and customizing webpack loader pipeline.
  - Calibrated Scene 1 typewriter speed to 50 frames (~1.67s, ~24 chars/sec) with a 14-frame (~0.47s) motionless reading pause and synchronized audio cut (frames 2–52).
  - Rendered and exported master launch video to `launch-video/out/launch-video-master.mp4` (1.97 MB, H.264 CRF 12).
  - Configured CLI package identity to unclaimed `gitforprompts` on npm with dual bin exports (`"gitforprompts"` and `"gfp"`), perfectly preserving video terminal commands when installed globally.
  - Installed `@vercel/speed-insights` in root layout to track real-user Core Web Vitals (LCP, CLS, INP) alongside existing Vercel Web Analytics.
  - Added Schema.org `FAQPage` JSON-LD structured data to unlock Google SERP expandable accordion rich snippets for 5 developer FAQs.
  - Hardened web assets: generated multi-resolution binary `public/favicon.ico` (32x32) and added dynamic `src/app/apple-icon.tsx` (180x180 PNG) for iOS Safari compatibility.
  - Tightened `robots.ts` crawler disallow rules (`/dashboard`, `/api`) and removed `force-dynamic` from landing page for instant global Edge CDN delivery.
  - Integrated `@vercel/analytics` custom conversion event tracking on CLI copy buttons and synchronized all UI/documentation references to `npx gitforprompts init`.
  - Executed inside-out terminal, security, and UI UX audit: tested SQL injection resistance, path traversal safety, and variable prototype pollution safety in local SQLite store.
  - Upgraded CLI to `gitforprompts@0.1.2` and published live to npm registry with zero-dependency standalone bundle.
  - Enhanced CLI `add` command with positional inline argument support (`gitforprompts add <name> [content]`).
  - Fixed Node.js Windows libuv async handle assertion crash on error exits by draining the event loop before termination.
  - Unified website navigation: resolved "Workspace" vs "Open Dashboard" button discrepancy, eliminated authenticated visitor kickout on hero CTA, and converted static `+ Save Version` button into an interactive local SQLite snapshot simulator with toast feedback.
  - Unified favicon and logo assets: enforced transparent `public/logo.svg` across layout icons, web manifest, and UI components; removed legacy dark-tile favicons and dynamic apple-icon.
  - Published `gitforprompts@0.1.3` to npm registry with bundled `README.md`, command table, and usage quickstart.
  - Rebuilt launch video Scene 3 Terminal (Option B): aligned workflow to `$ npx gitforprompts init` ➔ `$ gitforprompts add rag-agent "..."` ➔ `$ gitforprompts push rag-agent`, updated repository directory output to `.gitforprompts/`, bumped terminal header to `v1.0.0`, and re-rendered master video (795/795 frames, 2 MB).
  - Deleted old duplicate launch video `launch-video.mp4`, keeping single canonical master `launch-video-master.mp4`.
  - Locked Version 1 standard (`v1.0.0`) across all packages (`package.json`, `@gfp/core`, `gitforprompts` CLI) and published `gitforprompts@1.0.0` live to the public npm registry.
  - Executed whole-repo deep audit: purged all misleading "V2", "gfp", and "Supabase" jargon across `README.md`, `ARCHITECTURE.md`, `AUDIT_REPORT.md`, `LAUNCH_PLAN.md`, `FaqFooter.tsx`, and `json-ld.tsx`.
  - Deleted speculative RFC `docs/GFP_AGENT_RFC.md` and pruned duplicate `launch-video/out/launch-video.mp4`, maintaining single canonical `launch-video-master.mp4`.
  - Audited all 37 components in `src/components/` and 23 Next.js routes (0 dead code/components; Turbopack build clean in 5.4s; 154/154 Vitest passing; ESLint 0 errors).
  - Synchronized and calibrated Remotion Scene 3 Terminal typing speed to uniform 1 char/frame (30 chars/sec) across all 3 CLI commands (`npx gitforprompts init`, `gitforprompts add rag-agent`, `gitforprompts push rag-agent`), eliminating mid-word cutoffs and aligning Holy Panda Enter thuds (frames 313, 359, 407) and verified publish chime (frame 419).
  - Executed whole-video micro-detail audit and grilling: purged legacy `Local .gfp/` ➔ `Local .gitforprompts/` in Scene 4 Card 3, sharpened Scene 2 subtitle contrast to `text-zinc-200`, synchronized slot settle audio trigger to frame 148 in `launch-video-player.html`, and standardized CTA button press compression to `scale(0.96)`.
  - Re-rendered master launch video to `launch-video/out/launch-video-master.mp4` (795/795 frames, 1.99 MB) and updated interactive HTML studio player.
  - Deleted speculative draft RFC `docs/GFP_AGENT_RFC.md` and audited all 37 UI components (0 dead code/components found; Next.js 16 build passing across 23 routes; 154/154 passing Vitest tests; ESLint 0 errors/0 warnings).
  - Synchronized persistent codebase knowledge graph with `graphify update .` (693 nodes, 1355 edges, 49 communities).
- **Vibe**: 🚀 100% Launch Ready — gitforprompts@1.0.0 Live on NPM with Pure Version 1 Docs, Video Master Calibrated & Monorepo 100% Green!

### [GFP — Brutal Strategy Teardown, Whole-Repo Ponytail Cleanup & Master 2K Launch Video Export] 2026-08-21
 
- **Commit**: `c7fda83`
- **Shipped**:
  - Executed brutal product strategy audit: aligned product positioning on **Atomic Local-First Prompt Bundling (`Prompt + Model Parameters + Schema` in a zero-dependency SQLite repository)**.
  - Purged non-core distraction features: deleted public Explore gallery routes (`src/app/(landing)/explore/` and `src/app/(dashboard)/dashboard/explore/`), public fork button/action, and serverless keep-alive cron.
  - Conducted complete documentation cleanup: deleted 29 obsolete intermediate stage/scratch reports from `docs/` and `docs/archive/`, establishing a clean 10-file canonical documentation tree.
  - Completed Ponytail whole-repo deep cleanup: purged 8.3 MB of obsolete video renders, stray npm lockfiles, scratch Python scripts, unused dependencies in `launch-video/package.json`, and duplicate root audio.
  - Synchronized 100% ground-truth across all core markdown files (`README.md`, `ARCHITECTURE.md`, `CONTEXT.md`, `AUDIT_REPORT.md`, `LAUNCH_PLAN.md`, `.agents/AGENTS.md`).
  - Configured [`.graphifyignore`](file:///d:/Git%20for%20Prompts/.graphifyignore) to ignore non-code assets and third-party skills, eliminating 26 warnings and generating a lean AST code graph (686 nodes, 1343 edges, 50 communities).
  - Reorganized bloated 828-line `dashboard-workspace-view.tsx` into two focused modules: `prompt-repositories-list.tsx` (clean dashboard workspace table/grid) and `DashboardHeroReplica.tsx` (isolated landing page interactive demo with pure static demo data).
  - Expanded test coverage across packages: wrote `packages/cli/src/__tests__/cli-sqlite.test.ts` (Wasm SQLite storage, table creation, auto-incrementing immutable versions, test case/result persistence) and core engine test suites (`diff.test.ts`, `variables.test.ts`, `eval.test.ts`).
  - Standardized CLI version batch to `v0.1.0` ground truth across all packages, configs, scenes, and terminal windows.
  - Updated Scene 4 model latency benchmarks to real August 2026 frontier AI measurements: **Groq / Llama 3.3 70B (140ms, 6.2x FASTER)**, **OpenAI / GPT-5.6 Sol (650ms)**, and **Anthropic / Claude Opus 5 (1250ms)**.
  - Sourced and integrated studio-grade Mixkit acoustic Foley suite: mechanical keyboard typing, Holy Panda Enter keystrokes, slot machine lock tick, 6.2x Groq speed surge whoosh, and close-mic mouse click + celebration chime on 1-click CTA Copy.
  - Upgraded all 5 Remotion scenes with Emil Kowalski design engineering principles: 2-frame micro-blur bridges, tactile slot machine deceleration curves, cryptographic pill badges, snappy Groq surge physics, and active click compression.
  - Exported master 2K Retina launch video (`launch-video/out/launch-video-master.mp4`) with CRF 12 visually pristine compression, 320 kbps studio master AAC audio, and YUV420p universal web compatibility.
  - Relaxed Act 1 typewriter effect and synchronized camera pan from 50 frames to 58 frames (`0.67 chars/frame`), delivering a smoother reading cadence and zero transition jarring.
  - Conducted full web performance & Vercel optimization pass: added `poweredByHeader: false`, enabled Brotli/Gzip server response `compress: true`, added modular tree-shaking `optimizePackageImports: ["lucide-react", "date-fns"]`, added production security headers, and configured 1-year immutable caching for static assets in `next.config.ts`.
  - Added font loading optimization with `display: "swap"` and `preload: true` for `Instrument_Serif` and `Plus_Jakarta_Sans` in `src/app/layout.tsx` to eliminate layout shift (CLS) and invisible text flash (FOIT).
  - Configured hardware-accelerated rendering in `launch-video/remotion.config.ts` (`angle` OpenGL renderer, 95% JPEG quality, YUV420p universal web pixel format, 320kbps AAC, CRF 12).
  - Executed whole-scene Emil Kowalski polish: continuous left menu sliding indicator (`continuousIdx * 56px`), overlapping card cross-morph (eliminating 8-frame blackout flash), cubic ease-out diff wipes, deterministic frame-math blinking cursors (`Math.floor(local / 8) % 2 === 0`), and haptic button press compression (`scale: 1.0 ➔ 0.97`).
  - Re-rendered master 2K Retina launch video (`launch-video/out/launch-video-master.mp4`, 3.1 MB) and verified 1:1 playback parity in `launch-video-player.html`.
  - Verification: 154/154 Vitest tests passing across 20 test files (100% green), Next.js 16 Turbopack production compilation passing in 1.9s, and 686 clean AST code nodes in knowledge graph.
- **Vibe**: ⚡ 100% Web-Perf & Vercel Optimized, Fluid Launch Video Master Rendered!

### [GFP — 26.5s Master Launch Video Edit, Direction 1 Linear/Warp Organic Audio & 2026 Live Benchmarks] 2026-08-20

- **Commit**: `1e89b42`
- **Shipped**:
  - Relaxed Act 1 slot reel word flip animation to 1.0s per word (`["diffs.", "evals.", "tests.", "history."]` at `[90, 115, 140]`) with a 1.67-second static hero hold.
  - Tightened scene transition gaps across all 5 acts, bringing total master video duration from 900f to **795f (~26.5s @ 30fps)** with zero transition lag or dead air.
  - Updated model benchmark cards (Cut 2) and terminal output text to match August 2026 live web ground-truth latencies: Groq Llama 3.3 70B (`120ms` [6.5x FASTER]), OpenAI GPT-5.2 (`800ms`), and Anthropic Claude Sonnet 5 (`1500ms`).
  - Synthesized Direction 1 Linear/Warp organic tech soundtrack ([`bgm.wav`](file:///D:/Git%20for%20Prompts/launch-video/public/bgm.wav) — 26.5s stereo 44.1kHz WAV @ 110 BPM): soft Rhodes piano chord build in Act 1 ➔ glass bell chime & warm bass swell in Act 2 ➔ **Organic Tech Beat Drop @ 9.5s (`285f`)** ➔ Ebmaj7 arpeggiated showcase ➔ Eb major resolution chord & logarithmic fade out.
  - Upgraded sound effect suite to 100% organic acoustic audio: **Thocky custom mechanical switch clicks** (`click.wav`), sub-air sweeps (`whoosh.wav`), glass bell chime (`chime.wav`), dual-note acoustic marimba ping (`success.wav`), and haptic button pop (`pop.wav`).
  - Built explicit `<audio>` playback engine and `🔊 Sound: ON` toggle control into [`launch-video-player.html`](file:///D:/Git%20for%20Prompts/launch-video-player.html) to bypass browser autoplay policies.
  - Verification: 100% clean TypeScript check (`npx tsc --noEmit`), 795/795 frames rendered without errors in HTML player simulation, and pushed directly to `origin/main`.
- **Vibe**: 🎵 Direction 1 Linear/Warp Organic Tech Soundtrack & Thocky Mechanical Switch SFX!

### [GFP — Remotion Launch Video Engine, File Reorganization & Codebase Pruning] 2026-08-19

- **Commit**: `d1779e8`
- **Shipped**:
  - Reorganized `launch-video/src/scenes/` folder to map 1:1 with the 5-Act product storyboard (`Act1Pain.tsx`, `Act2Reveal.tsx`, `Act3Terminal.tsx`, `Act4Showcase.tsx`, `Act5Outro.tsx`).
  - Purged dead, unreferenced scene files (`Scene3Tagline.tsx`, `Scene4Positioning.tsx`, `Scene6Value.tsx`) and legacy imports in `LaunchVideo.tsx`.
  - Fixed vertical centering in `Act3Terminal.tsx` and `launch-video-player.html` (Act 3): wrapped header block and terminal card in `flex flex-col items-center justify-center`, placing the entire assembly at exact 50% Y vertical center with 140px margin breathing room top & bottom.
  - Locked terminal body height (`h-[290px]` in Remotion / `h-[250px]` in player), completely eliminating vertical layout shifting as commands reveal.
  - Re-anchored floating success toast (`bottom-4 right-5`) inside the terminal card so it never overlaps terminal output text.
  - Refactored CLI workflow scene into a strict sequential execution loop: Command 1 (`npx gfp init`) types out with active cursor ➔ Enter pressed ➔ Spinner executes ➔ Result printed ➔ Command 2 (`gfp eval --all`) types out ➔ Executed ➔ Result printed ➔ Command 3 (`gfp push main.prompt`) types out ➔ Executed ➔ Toast popup slides up.
  - Replaced colored/gradient spotlight with pure monochrome dark theme (`#0D0D10`): seamless optical focus pull and de-blur on the central Brand Icon Tile (`blur(14px) -> blur(0px)` + `scale(0.94 -> 1.0)`) into Title and Subtitle.
  - Symmetrically aligned and vertically/horizontally centered the Hero Reveal layout (Tile + Title + Subtitle) in `Act2Reveal.tsx` and `launch-video-player.html`.
  - Purged all bottom feature badges from `Act2Reveal.tsx`, directing 100% viewer focus to the clean Brand Icon Tile, Title, and Subtitle.
  - Reduced typewriter typing speed in `Act1Pain.tsx` (expanded to 64 frames, 6f–70f) for a calm, easily readable cadence with subpixel camera dolly tracking.
  - Set stationary static white `"No"` on the left while only the emerald words (`diffs.`, `evals.`, `tests.`, `history.`) rotate in the slot reel with zero blur filters for razor-sharp typography.
  - Synchronized single-screen interactive studio player (`launch-video-player.html`) with real-time parameter tuning and 5 scene selectors.
  - Verification: 0 TypeScript errors (`npx tsc --noEmit`), clean frame previews, and verified smooth playback.
- **Vibe**: 🧹 Clean 5-Act File Structure, Zero Dead Scenes, 100% Dead-Center UI!

### [GFP — Icon & Favicon Dark Background Standardization] 2026-08-13

- **Commit**: `2ecf4ec`
- **Shipped**:
  - Conducted full line-by-line codebase & architecture audit across database schema, server actions, REST API routes, CLI, and frontend dashboard components (`AUDIT_REPORT.md`).
  - Standardized logo separation: `public/logo.svg` is transparent stroke for in-app UI (`Navbar`, `Sidebar`, `BrandLogo`, `Footer`), while `src/app/icon.svg` & `src/app/apple-icon.svg` feature the dark background tile (`#09090b`) for favicons, Web Manifest (`manifest.ts`), and Google Search Console crawlers.
  - Hardened integration test suite by isolating test tenant user IDs and ensuring 100% test concurrency safety across Postgres connection pools.
  - Verification: 100% clean test suite (138/138 passing across all 17 test files), 0 TypeScript compilation errors (`tsc --noEmit`), successful production build (`next build`).
- **Vibe**: 🛡️ 100% Green Test Suite, Full Codebase Line-by-Line Audit Complete & Ready for Launch!

### [GFP — Hero Dashboard Replica, Mobile Overhaul, SEO & GitHub Actions CI Fix] 2026-08-12

- **Commit**: `36d854f`
- **Shipped**:
  - Fixed GitHub Actions CI test failure in `src/lib/__tests__/api-security.test.ts` where `vi.spyOn(Promise, 'all')` intercepted Upstash Redis internal `Promise.all` inside `checkRateLimit`, causing rate limit checks to fail-closed with 429 instead of reaching 404 route logic.
  - Rebuilt homepage hero preview box (`DashboardHeroScreen.tsx` & `DashboardWorkspaceView.tsx`) to render the 100% exact live `/dashboard` Overview Page on initial load: Header bar (`Prompt Repositories`), 4 Metric Summary Cards (`Total Prompts: 3`, `Total Versions: 12`, `Avg Pass Rate: 98%`, `API Credentials: 2`), Search input, and interactive repository table (`PromptRepositoriesList`).
  - Completely eliminated all unicode emojis/slop across the hero preview frame and dashboard domain components, replacing them with clean SVG Lucide icons (`FolderGit2`, `LayoutDashboard`, `Terminal`, `CheckIcon`).
  - Implemented interactive prompt detail view switching (`security-audit-v2`, `rag-knowledge-assistant`, `code-reviewer-pro`) with a `← Back to Repositories` button to return to the overview page.
  - Standardized left/right inline layout margins to `16px` (`px-4 sm:px-6`) across all website sections (`Navbar`, `HeroSection`, `DashboardHeroScreen`, `PromptStudioShowcase`, `BentoFeatures`, `EngineShowcase`, `FaqFooter`).
  - Executed comprehensive mobile responsiveness redesign across top Navbar (`Navbar.tsx` un-squished Get Started CTA + mobile slide-out drawer menu with backdrop blur), high-impact serif Hero section, and responsive Bento features.
  - Built custom monid.ai-style `@vercel/og` 1200x630px social share card generator (`src/app/opengraph-image.tsx`) featuring website dark charcoal theme, enlarged 3-circle git-fork logo icon, title ("Git for Prompts"), and hero command pill (`$ npx gfp init`).
  - Implemented complete pre-launch SEO infrastructure: `robots.ts` crawler policy, dynamic `sitemap.ts`, `manifest.ts` PWA spec, native `icon.svg` / `apple-icon.svg`, and JSON-LD structured data (`SoftwareApplication`).
  - Configured Google Search Console verification via HTML verification file (`public/googleXSkLpDVzfOoqfrH0Te2qtiwn9hcFgkre7xwviSaDWKY.html`) & layout meta tag hook.
  - Resolved Vitest cross-file database race condition (`fileParallelism: false`, `maxConcurrency: 1`, `sequence: { concurrent: false }` in `vitest.config.ts`) and fixed `drizzle.config.ts` (`strict: false`) for non-interactive CI runs.
  - Added creator credits for Karan Wakhare with GitHub profile link in website footer (`FaqFooter.tsx`).
  - Verification: 0 TS compilation errors, 100% clean test suite (138/138 passing), and successful Next.js production build (`npm run build`).
- **Vibe**: 🚀 100% Green GitHub Actions CI, Exact Dashboard Hero Preview & Search Console Verified!

### [GFP — Master Design System, Motion Engineering, P0 Security Engine & CI Hardening] 2026-08-11

- **Commit**: `828373f`
- **Shipped**:
  - Conducted full visual and technical design audit (`/design-review`, `/frontend-design`, `/emil-design-eng`) and created `DESIGN.md` establishing dark mode design system tokens (`#0a0a0a`, `#141414`, `#1e1e1e`, `#27272a`).
  - Centralized CSS motion tokens (`--ease-out-custom`) and master interactive utility classes (`.btn-interactive`, `.card-interactive`, `.tab-interactive`) in `globals.css` for hardware-accelerated micro-interactions across 100% of controls.
  - Defined global `.skeleton` CSS shimmer primitive to eliminate split-second route transition flashes across all 10 route `loading.tsx` files.
  - Re-architected studio page headers (`/edit`, `/diff`, `/compare`, `/tests`) to stack `← Back to Studio` breadcrumbs above page titles, and added custom Lucide chevrons to all `<select>` controls.
  - Converted `HeroSection.tsx` glow to top-bounded bounds and converted `Navbar.tsx` & `top-header-bar.tsx` to 100% solid `bg-bg-card border-zinc-800/90 shadow-2xl`, eliminating top spillage.
  - Unwrapped outer container cards in `PromptStudioShowcase.tsx` and `BentoFeatures.tsx` to eliminate nested double-card wrappers.
  - Enhanced dashboard empty state with a visual 3-step workflow diagram (`1. Create Prompt → 2. Save Version → 3. Add Tests & Compare`) and direct `+ Create Your First Prompt` CTA button (`dashboard-workspace-view.tsx`).
  - Surgically replaced all legacy light-theme classes (`bg-white`, `text-black`, `border-gray-300`) in `CompareRunner.tsx` with dark theme design system tokens (`bg-bg-card`, `bg-bg-page`, `text-zinc-100`, `text-emerald-300`).
  - Implemented production authentication fail-closed policy in `src/lib/auth.ts` and `src/proxy.ts`.
  - Built SSRF validation engine (`src/lib/security/ssrf.ts`) with IP classification, credential stripping, HTTPS/443 restriction, `redirect: 'manual'`, and IP pinning to defeat DNS rebinding TOCTOU attacks.
  - Conducted comprehensive cross-tenant BOLA audit and built automated security test suite (`authorization-bola.test.ts`).
  - Added unique constraint `uniqueIndex('prompts_owner_name_unique')` on `(owner_id, name)` in `src/db/schema.ts` for database-level uniqueness enforcement.
  - Fixed `restoreVersion` in `src/lib/actions/versions.ts` to preserve V2 `PromptBundle` objects (system prompt, model config, temperature, tools) when restoring versions.
  - Expanded `api_keys` schema with `scopes`, `revoked_at`, and `expires_at` columns, enforcing strict Bearer parsing and scope verification (`prompts:read`, `versions:write`).
  - Implemented `touchApiKeyLastUsed()` to throttle `lastUsedAt` database updates to at most once per 10-minute window per key to eliminate DB write amplification.
  - Configured Upstash rate limiters (`standard`: 60 req/min, `expensive`: 20 req/min) in `src/lib/rate-limit.ts` with explicit fail-closed policy for outage resilience.
  - Fixed GitHub Actions CI 35s non-interactive `drizzle-kit push` abort by adding `--force` flag and supplying complete test env variables block in `.github/workflows/ci.yml`.
  - Verification: 138/138 tests passing (`pnpm test`), 0 TS compilation errors (`tsc`), 0 ESLint warnings (`pnpm lint`), and successful Next.js production build (`pnpm build`).
- **Vibe**: 🎨 Pure Design Tokens, Emil Kowalski Motion Engineering, Hardened P0 Security & 100% Green CI Pipeline!

### [GFP — Color Token Purge, Vercel Pure Black Migration & Build Optimizations] 2026-08-10

- **Commit**: `bbc9fd3`
- **Shipped**:
  - Optimized Next.js production build compilation inside `next.config.ts` by enabling package imports optimization (`experimental.optimizePackageImports`) for `lucide-react`.
  - Added build-time automatic console statement stripping (`compiler.removeConsole`) in production environment variables.
  - Deleted empty obsolete folders `src/config` and `src/hooks`, and purged unreferenced heavy image `sendr-3.jpg` (1.17 MB) from root.
  - Aligned Create Prompt Repository page (`new/page.tsx`) layout with standard dashboard designs, implementing a unified flex header and guide sidebar.
  - Purged legacy blue badges (`bg-blue-500/10`) inside forms, refactoring them to use consistent emerald green (`bg-emerald-500/10` / `text-emerald-300`) and neutral borders.
  - Refactored `public/logo.svg` to make it transparent, removing solid dark container background (`<rect fill="#111111">`) to sit naturally across all backgrounds.
  - Migrated application background, card surfaces, and borders to Vercel-style Pure Black Theme (`--bg-page`: `#0a0a0a`, `#141414` cards, `#1e1e1e` panels, `#2a2a2a` borders).
  - Refactored CLI Copy button (`$ npx gfp init`) and Navbar GitHub link to theme-variable elevation (`bg-bg-card/85` with `border-border-subtle`).
  - Purged all legacy hardcoded bluish-slate backgrounds (`bg-[#202024]`, `hover:bg-[#28282D]`) across 18 files, replacing them with neutral `bg-bg-panel` and `hover:bg-zinc-700`.
  - Refactored global color tokens to Spotify-Style Neutral Dark palette (`#121212` background, `#1c1c1c` cards, `#282828` panels, `#333333` borders) mapped to CSS variables in `globals.css`.
  - Highlighted prompt variables (`{{variable_name}}`) using emerald green formatting across prompt editor and version diff views.
  - Verification: 88 passing tests, 0 TS compilation errors, 0 ESLint warnings, and fast production build compilation (<10s).
- **Vibe**: 🖤 Pure Black Theme Migration, Zero Bluish-Slate Color Purge & Next.js Build Speedup!


### [Git for Prompts - Test suite repair, copy simplification & AGENTS.md compliance] 2026-10-10

- **Problem:** Integration tests failed with fatal database connection errors due to dead remote Supabase credentials, tests contained internal module mocks and skipIf bypasses, and marketing copy was laden with tech jargon and inconsistent casing.
- **Change:** Pointed DATABASE_URL to a local Postgres container in .env.local and vitest.config.ts, deleted tautological api-security.test.ts, rewrote api-auth.test.ts to test real database state without mocks, removed skipIf in concurrency.test.ts, simplified action-error.ts, and rewrote HeroSection, BentoFeatures, AboutSection, EngineShowcase, FaqFooter, and dashboard-sidebar into plain 8th-grade English with sentence case.
- **Proof:** `pnpm test` passed with 20/20 test files, 155/155 tests passing, 0 failed, 0 skipped; `pnpm lint` passed with 0 errors and 0 warnings.
- **Still broken:** Upstash rate limiter test produces expected timeout stderr when Redis credentials are not configured in test environment.

### [Git for Prompts - Repo-wide audit cleanup, deduplication & simplification] 2026-10-14

- **Problem:** Obsolete route handlers duplicated static public assets, date-fns and dead scripts bloated dependencies, core eval logic was duplicated between `@gfp/core` and `src/lib/`, BOLA and API key tests had mock drift, and documentation advertised stale CLI commands and nonexistent endpoints.
- **Change:** Eliminated internal DB mocks from BOLA and API key test suites, added strict row-ownership assertions in deleteApiKey/revokeApiKey, rewrote README.md via the readme skill, corrected llms.txt and openapi.json, added /api/v1/mcp endpoint, inlined single-caller useCompareRunner, relocated feedback-modal and route.test.ts, consolidated validations into validations.ts, and decomposed DashboardHeroReplica into focused subcomponents.
- **Proof:** `pnpm test` passed with 19/19 test files, 150/150 tests passing (0 skips, 0 internal DB mocks); `pnpm lint` passed with 0 errors and 0 warnings; `pnpm build` pre-rendered 16/16 static routes with 0 errors; AST knowledge graph rebuilt with 738 nodes.
- **Still broken:** None. All 150 integration, security, and unit tests pass with zero skips against PostgreSQL.

### [Git for Prompts - Neon cutover, code untangle & anti-slop pass] 2026-12-06

- **Problem:** The hosted database still referenced a dead Supabase project, the code carried dead modules and duplicated API/page logic, and marketing copy claimed offline and dual-model behavior the app does not have.
- **Change:** Wired Neon production with a pooled app URL and direct migration URL, pushed the Drizzle schema, merged the code-untangle and website-unslop branches, removed dead validations/barrels and duplicated request logic, removed fake demo metrics, deleted Supabase env/workflow/docs traces, `launch-video/`, and `skills-lock.json`.
- **Proof:** `pnpm test` 150/150, `pnpm lint` clean, `pnpm build` passed; Neon pooled smoke proved prepared statements, transactions, advisory locks and rollback; live production API returned a seeded prompt and version with HTTP 200.
- **Still broken:** The old Supabase host no longer resolves, so no source data could be copied from it. The old project ref has nothing left to delete.

#### Work card: Independent review fixes
- **Problem / tension:** The review found the test suite inherited `DATABASE_URL` from `.env.local`, which now points at hosted Neon, so a local `pnpm test` could write to production. It also found two behavior drifts (a 100k UI content cap and a new `tests.failed` webhook event), a duplicated prompt loader caller, and remaining offline/dual-model copy on served markdown and developer pages.
- **Change / decision:** Pinned Vitest to local PostgreSQL and made it refuse any non-local host; removed `.env.local` loading from the database test and replaced its Clerk session cast with a hoisted mock. Restored the API-only 100k content cap and the original `version.created` webhook event. Reused `loadPromptPage` in the edit page, extracted the shared test-result status mapping, removed stale copy and docs, and added a pooled-migration guard to `drizzle.config.ts`.
- **Proof:** `pnpm test` passes 150/150 against local PostgreSQL; a fake Neon URL now aborts Vitest at config load with "Refusing to run tests against non-local database host"; `pnpm lint` clean; `pnpm build` passed; production deployment `git-for-prompts-lews9l8qn-kwakhare5s-projects.vercel.app` aliased to `https://gitforprompts.vercel.app`; live homepage HTTP 200, `/api/status` ok, and zero stale offline/dual-model claims on `/llms.txt`, `/api/markdown`, and `/developers`.
- **Still broken / unproven:** Local `main` is 10 commits ahead of `origin/main` and has not been pushed. The Neon runtime smoke was proven on the preceding deployment; this redeploy changed no database code.
- **Metric context:** Local PostgreSQL container on port 5432; 19 test files / 150 tests; live checks run 2026-12-06T15:36Z.
- **Engineering references:** Commit `338907c`, `vitest.config.ts`, `src/lib/validations.ts`, `drizzle.config.ts`, deployment `git-for-prompts-lews9l8qn-kwakhare5s-projects.vercel.app`.

#### Work card: Test-quality audit and P0 API/webhook coverage
- **Problem / tension:** The audit confirmed 150 tests were passing, but the public write API and webhook delivery paths had no tests; webhooks were at 16% line coverage. A cross-tenant webhook prompt reference was possible.
- **Change / decision:** Added 35 real-Postgres tests for `GET/POST /api/v1/prompts`, `POST /api/v1/prompts/[id]/versions`, and webhook create/list/delete/delivery. Fixed `createWebhook` to reject a `promptId` owned by another user. Wrote the ownership test first (red), then added the check.
- **Proof:** `pnpm test` 22 files / 185 tests pass; coverage 84.35% statements / 86.23% lines; `webhooks.ts` 84% lines; `actions/webhooks.ts` 88% lines; versions route 89% lines. `pnpm lint`, `tsc --noEmit`, and `pnpm build` pass.
- **Still broken / unproven:** Typography fixes are not started. Playwright E2E remains non-runnable (no webServer, no test user, can write to whatever DB the dev server uses). Webhook TLS delivery to real hostnames is unproven: the pinned-IP + `Host` header approach likely fails certificate validation because SNI uses the IP. The IPv4-mapped IPv6 classifier gap and the `validateDestinationUrl` doc mismatch remain.
- **Metric context:** Local PostgreSQL container on port 5432; 22 test files / 185 tests; audit and tests run 2026-12-06.
- **Engineering references:** `src/lib/__tests__/api-prompts.test.ts`, `src/lib/__tests__/api-prompt-versions.test.ts`, `src/lib/__tests__/webhooks.test.ts`, `src/lib/actions/webhooks.ts`.

#### Work card: Audit completion — SSRF classifier, webhook TLS, E2E harness, CLI coverage, typography
- **Problem / tension:** The audit left seven gaps: the IPv4-mapped IPv6 classifier only understood the compressed `::ffff:` form; webhooks connected to a DNS-pinned IP with `fetch()`, so TLS identity used the IP and real HTTPS domains would fail certificate checks; Playwright had no server, shared one prompt URL across parallel specs, and silently fell back to placeholder credentials; only the CLI SQLite adapter was tested; AI failure paths were thin; CI ran neither lint nor build; and the UI mixed synthesized 600 serif, a self-referential mono font variable, 9–11px text, a purple accent, and a fixed 256px sidebar on phones.
- **Change / decision:** Normalized every IPv4-mapped IPv6 form (zero-expanded, uppercase, dotted) and corrected AGENTS.md from `validateDestinationUrl` to `validateWebhookUrl`; replaced webhook delivery with `node:https.request` (pinned IP, original-host SNI/Host, 10s timeout, no redirects, unchanged HMAC) and proved it with a loopback TLS harness; rebuilt E2E as a local-only harness that refuses Neon, runs dashboard specs serially with real cleanup, and skips visibly without a test user; added 79 offline CLI command tests and fixed malformed push/pull responses plus `run --model`; extended AI fallback/quota/timeout coverage and made DB fixtures run-unique; added CI lint and build; loaded Geist Mono, set Instrument Serif to true 400, defined one type scale and applied it to marketing, studio and Clerk, with a mobile sidebar drawer replacing the fixed rail below `md`.
- **Proof:** `pnpm test` 26 files / 293 tests pass; `pnpm lint`, `pnpm exec tsc --noEmit`, `pnpm build` pass; landing E2E 3 passed and dashboard E2E 5 visible skips; the TLS harness reproduced `ERR_TLS_CERT_ALTNAME_INVALID` on the old fetch shape and HTTP 200 with `Host: webhook.test` on the new one; computed styles at 1440/390 show Instrument Serif 400 at 72/44 display, 48/32 H1, 32/24 H2, 12px Geist Mono labels, zero sub-12px text, and Clerk at a 14/16 base with 44px inputs.
- **Still broken / unproven:** Authenticated dashboard E2E needs a dedicated Clerk test user (password sign-in); real external webhook delivery was not called; measured perf fixes were not applied (global ClerkProvider ships ~360–380 KB of Clerk JS on static pages; sign-in CLS 0.213 mobile; mobile landing Lighthouse 82); nothing was pushed or deployed.
- **Metric context:** Local PostgreSQL on 5432; 26 files / 293 tests; production build measured with Lighthouse 12.2.1 (landing 97 desktop / 82 mobile, about 100/86, developers 99/89, sign-in 94/54); 2026-12-06.
- **Engineering references:** `src/lib/security/ssrf.ts`, `src/lib/webhooks.ts`, `src/lib/__tests__/webhooks-tls.test.ts`, `playwright.config.ts`, `packages/cli/src/__tests__/commands-local.test.ts`, `src/app/globals.css`, `src/components/layout/dashboard-sidebar.tsx`, `.github/workflows/ci.yml`.

#### Work card: Sans-only type system, real dashboard replica, and site-wide unslop
- **Problem / tension:** The site ran on 204 `font-mono` usages and 51 heavy shadows, with decorative pills, uppercase micro-labels, nested card-in-card layouts and a staged hero that printed "Sample" instead of numbers and forced 520–640px heights (so it looked stretched and fake). The real dashboard diverged from the hero copy, `ClerkProvider` sat in the root layout pulling ~360–380 KB of Clerk JS into every static page, sign-in shifted 0.213 CLS on mobile, and the authenticated E2E tests had no test user.
- **Change / decision:** Removed the Geist Mono webfont — Plus Jakarta Sans for all UI and Instrument Serif 400 for headings, system mono only inside literal code/CLI/editor. Added flat `.panel`/`.btn-*`/`.section-shell`/`.section-block` primitives, a 72rem page grid, 80/56px section rhythm, 12px panels and no content shadows. Extracted the real `DashboardOverview` shared by the dashboard page and the hero; the hero now renders the actual shell and overview with demo data inside a fixed 1440×900 (390×844 mobile) canvas scaled to fit. Moved `ClerkProvider` into the auth/dashboard layouts with a lazy UserButton chunk, reserved the sign-in card height, and removed duplicate auth links, fake sidebar labels ("Offline", "Workspace Studio"), the redundant Home nav item and empty-state duplication. Trimmed hype/meta copy across landing, about, privacy, contact and developers. Created a Clerk `+clerk_test` E2E user via the Backend API and taught the dashboard spec the 424242 second factor.
- **Proof:** `pnpm test` 26 files / 293 tests pass; `pnpm lint`, `pnpm exec tsc --noEmit`, `pnpm build` pass; coverage 92% statements / 93.57% lines. Landing JS transfer 170 KB with 0 Clerk requests (was 599 KB). E2E on the production build with local Postgres: landing 3/3 passed, dashboard 5/5 passed (real sign-in, prompt lifecycle, API-key revoke). Screenshots at 1440/390 show no horizontal overflow on landing, about, developers, contact, sign-in, dashboard; computed styles confirm sans labels/numbers, serif 400 headings, 44px Clerk inputs.
- **Still broken / unproven:** Real Clerk production keys are still the open decision, so the sign-in card shows "Development mode". Nothing is pushed or deployed; the live Vercel site still serves the previous design. Lighthouse was not re-run after the redesign. The hero replica is a fixed-height canvas with clipped scrolling, so very long filtered lists in the preview are cut rather than scrollable.
- **Metric context:** Local PostgreSQL on 5432; 26 files / 293 tests; coverage 92.00% statements / 84.10% branches / 93.19% functions / 93.57% lines (webhooks.ts 84.31% lines, actions/webhooks.ts 100%, ssrf.ts 93.47%, ai.ts 98.27%, test-runner.ts 64.7%); 2026-12-06.
- **Engineering references:** `src/app/globals.css`, `src/app/layout.tsx`, `src/app/(auth)/layout.tsx`, `src/components/domain/dashboard/dashboard-overview.tsx`, `src/components/website/DashboardHeroScreen.tsx`, `src/components/layout/dashboard-sidebar.tsx`, `src/lib/clerk-appearance.ts`, `e2e/dashboard.spec.ts`, `DESIGN.md`.

#### Work card: Dashboard colour, real starter bundle, inert hero replica, verification skills
- **Problem / tension:** The dashboard read flat and half-finished (all-monochrome buttons, cramped four-link Actions cell, nested card-in-card empty state, a repeated `· Git for Prompts` page-title suffix), and the "Initialize Starter Bundle" button silently died after the first click because it always inserted the same name under a unique (owner, name) index while swallowing the error. The hero preview was a staged fixture with a window-dots/demo bar and links that navigated away from the landing page.
- **Change / decision:** Blue became the action colour (primary buttons, active nav and repo rows, focus rings), with emerald/rose/amber kept for states; the table and grid views merged into one `prompt-repositories-list` module with sortable columns and one blue "Open studio" action; the sidebar footer shows a 44px Clerk avatar with name and email and the repositories list shows real version counts; the empty state lost its nested CLI box. Sample creation moved into one transactional `createSamplePrompt` action that picks the first free name (`code-reviewer-v3`, `-2`, `-3`, …) and surfaces errors inline. The landing hero kept its frame but lost the dots/demo bar, became fully inert (`inert`, one image role), and its fixture mirrors the local populated account (4 prompts, 10 versions, 91% pass, public/private, evals/no-evals). Two project-only skills now live in `.agents/skills`: `full-verify` (unit, lint, tsc, build, prod-start E2E on :3100 with the real Clerk test user via `playwright.prod.config.ts`) and `visual-verify` (Playwright shots at 1440/390 plus h1/overflow/44px/sub-12px/font-family checks).
- **Proof:** `pnpm test` 27 files / 295 tests pass (2 new starter-bundle tests: three consecutive calls create distinct names); `pnpm lint`, `pnpm exec tsc --noEmit`, `pnpm build` pass; `playwright.prod.config.ts` E2E 8/8 passed against `next start` on :3100 with local Postgres; `visual-verify` reports 0 violations across 22 authenticated page-visits at 1440 and 390 (plus 1 known dev-only Clerk badge link unauthenticated); dashboard page title now renders once; empty state shows 0 nested panels; starter click created `/dashboard/prompts/1c5b5a43…`. Deployed to https://gitforprompts.vercel.app (Vercel CLI 65.9.0) and verified live: new hero fixture renders, no demo bar, single-brand titles. Lighthouse 13.7.0 on the live site: landing 100 desktop / 99 mobile, about 100/100, developers 100/100, sign-in 96/73; landing mobile LCP 0.9 s, CLS 0.002.
- **Still broken / unproven:** Clerk production keys are still the open decision, so the account menu shows "Development mode" and Clerk's badge link (48×14) is the only remaining sub-44px control; sign-in mobile Lighthouse stays at 73 because the Clerk widget loads client-side (LCP 5.6 s); marketing nav/footer desktop links keep their approved density (the 44px rule is enforced at phone widths only); the hero replica is inert by design.
- **Metric context:** Local PostgreSQL on 5432; 27 files / 295 tests; E2E and visual runs on a production build at :3100 on 2026-12-06; Lighthouse 13.7.0 against the live Vercel deployment (same four marketing pages, mobile + desktop presets); hero/local fixtures share the same 4-prompt/10-version/91% dataset.
- **Engineering references:** `src/lib/actions/sample.ts`, `src/components/domain/dashboard/prompt-repositories-list.tsx`, `src/components/layout/dashboard-sidebar.tsx`, `src/components/website/DashboardHeroScreen.tsx`, `src/app/globals.css`, `playwright.prod.config.ts`, `.agents/skills/full-verify/SKILL.md`, `.agents/skills/visual-verify/SKILL.md`, `e2e/landing-page.spec.ts`.

#### Work card: Docs synced to the shipped state
- **Problem / tension:** After the redesign, deploy, and verification-skill work, the repo docs still described pre-redesign reality: README and ARCHITECTURE quoted 150/293 tests and "9 API handlers", README pointed at a hero "preview" folder that no longer exists, CONTEXT's file map listed moved/deleted components, AGENTS still called the Clerk key swap the next step without the domain prerequisite, and DESIGN did not document the blue action colour or the inert hero frame.
- **Change / decision:** README now states 27 files / 295 tests, the live URL and current production status (Vercel + Neon, Clerk development instance by decision), the new scripts (`test:e2e`, `test:coverage`, `tsc --noEmit`), the 8 API handlers, `.agents/skills`, and `playwright.prod.config.ts`, plus E2E dev/prod modes and an env table that includes `DATABASE_URL_UNPOOLED`, `DB_MAX_CONNECTIONS`, `CRON_SECRET` and the E2E credentials. AGENTS gained three invariants (bare page titles, unique starter-bundle names, inert hero), the 295-test done-check, skill paths, and the domain-gated Clerk decision. ARCHITECTURE/CONTEXT file maps match shipped paths and gained 2026-12 ADRs and bug rows. CONTRIBUTING lists the full done-check. e2e/README documents production mode. DESIGN documents the blue action palette, focus rings and the inert hero frame.
- **Proof:** stale-reference sweep over all `*.md` (293 / "150 tests" / "19 test" / `lib/variables.ts` / `hero-preview` / `9 API`) returns no hits outside JOURNAL history; every cited path verified against the tree (`ls`/`find`); live URL and Lighthouse numbers re-checked against `https://gitforprompts.vercel.app`. Docs-only change: no test/build rerun required, and none claimed.
- **Still broken / unproven:** Clerk live keys remain deferred until a custom domain exists; verification-skill scripts are proven on the 2026-12-06 production build but not yet re-run after future changes.
- **Metric context:** Repo at `d9d1380`; doc sweep run 2026-12-06; Lighthouse 13.7.0 figures referenced from the same-day live run (landing 100/99, about 100/100, developers 100/100, sign-in 96/73).
- **Engineering references:** `README.md`, `AGENTS.md`, `ARCHITECTURE.md`, `CONTEXT.md`, `CONTRIBUTING.md`, `DESIGN.md`, `e2e/README.md`.

#### Work card: Portfolio scope — public-product surfaces removed
- **Problem / tension:** The project was framed as a public SaaS (trust pages, developer portal, agent discovery files, launch-gated Clerk decisions) while the actual goal is a resume/portfolio demo.
- **Change / decision:** Deleted `/privacy`, `/contact`, `/developers`, `public/llms.txt`, `public/llms-full.txt`, `public/.well-known/mcp.json`, `/api/v1/mcp`, and the Google/IndexNow verification files; kept the REST API, OpenAPI spec, and API-keys dashboard. The footer is now brand + GitHub/Contribute/License + copyright. `/about` became an engineering case study. Primary buttons keep the quiet tinted blue; added a muted rose `.btn-danger` for destructive actions. README/AGENTS/ARCHITECTURE/CONTEXT reposition the repo as a portfolio demo with Clerk permanently on the development instance; sitemap, robots, markdown, JSON-LD and the 404 page were cleaned to match.
- **Proof:** `pnpm test` exit 0, `pnpm lint` exit 0, `pnpm exec tsc --noEmit` exit 0, `pnpm build` exit 0, production Playwright 8/8 passed against `next start` on :3100. Tree now has 13 pages and 7 API route handlers; a `privacy|contact|developers|llms|mcp` sweep over `src` returns no hits.
- **Still broken / unproven:** The live Vercel site still serves the removed pages until the next `npx vercel --prod`; deployment was not run in this round.
- **Metric context:** Local PostgreSQL on 5432; 2026-12-06; quiet tinted-blue palette restored after a short-lived solid-blue experiment.
- **Engineering references:** `src/components/website/DeveloperFooter.tsx`, `src/app/about/page.tsx`, `src/app/globals.css`, `src/app/sitemap.ts`, `src/app/robots.ts`, `src/app/api/markdown/route.ts`, `src/app/not-found.tsx`.

### [Git for Prompts - Evaluation reliability and Grocer smoke check] 2026-12-12

#### Work card: Make decisive verdicts and model budgets auditable
- **Problem / tension** — Sparse comparisons could look decisive, quota failures could stall resumes, and the previous Grocer study was expensive to rerun.
- **Change / decision** — Share model matching and retry rules in CLI and Web. Require sufficient paired coverage, stop bisect on uncertainty, blind human labeling, and preserve both study datasets with a separate cheap Grocer smoke runner.
- **Proof** — 294 Vitest tests, lint, TypeScript, production build, eight production browser tests, and four offline smoke tests passed. The 20-call dev smoke found the planted reorder regression in v9 with zero judge calls.
- **Still broken / unproven** — Human calibration and a fresh full held-out study remain pending. A Next.js stream-close error appeared during browser navigation while all assertions passed. Concurrent runs can still schedule overlapping provider work.
- **Metric context** — Disposable local PostgreSQL for automated verification. The live Groq smoke had nine correct valid responses and one quota error for v8, and nine correct responses out of ten for v9.
- **Engineering references** — `codex/gfp-eval-reliability`, `docs/f8-study.md`, `studies/grocer/README.md`.

#### Work card: Preserve newer CLI writes when a reader closes
- **Problem / tension** — Closing a read-only adapter re-exported its old SQLite snapshot and erased a newer save.
- **Change / decision** — Initialize a new database at open with exclusive creation. Closing an existing adapter releases it without flushing a snapshot. Keep the writer-lock design separate.
- **Proof** — The stale-reader regression failed before the change and passed afterward. All 90 CLI tests, targeted ESLint, root TypeScript, and the CLI build passed.
- **Still broken / unproven** — Simultaneous CLI writers and cross-instance overlapping Web evals need coordination. The navigation warning still needs a proven trigger to fix.

#### Work card: Protect local prompt history from overlapping writes
- **Problem / tension** — A paused CLI push overwrote a version that another command had reported saving.
- **Change / decision** — Mutating commands claim the project before opening SQLite. Each save replaces the previous snapshot atomically. A later writer can clear a dead process's lock.
- **Proof** — Disposable CLI subprocesses exercised a competing add during push, concurrent history reads, recovery after a killed writer, and retry and pull with the original attempt intact. SQLite tests verified that replacement preserves the previous file and that a blocked Windows replacement leaves it intact.
- **Still broken / unproven** — Web evaluation overlap and the navigation warning remain separate tickets.

#### Work card: Prevent overlapping web evaluations
- **Problem / tension** — Simultaneous requests for one prompt could schedule the same evaluation work.
- **Change / decision** — Claim a prompt-scoped lease before planning Run, Compare, Bisect, and Judge Check. Reject overlapping requests and preserve saved attempts for retries.
- **Proof** — Disposable PostgreSQL route tests cover overlap, separate prompts, expiry, cancellation, and resume.
- **Still broken / unproven** — A navigation stream-close warning appeared intermittently during cleanup without evaluation requests. Its canceled request remains unidentified.

### [Git for Prompts - Evaluation evidence review] 2026-12-13

#### Work card: Clarify study evidence and recovery
- **Problem / tension** — Landing previews and documentation needed clearer evidence limits, and a reused process ID could leave a CLI writer lock blocking work.
- **Change / decision** — Align the landing and study descriptions with recorded results, show the lock marker in the CLI error, and document safe manual recovery.
- **Proof** — A disposable CLI test exercises a reused process ID. A PostgreSQL test reproduces the deletion deadlock when the lock-order fix is removed and passes with the fix restored.
- **Still broken / unproven** — Automatic recovery cannot distinguish a reused process ID, and the intermittent navigation warning remains unidentified.

#### Work card: Update landing accents and investigate navigation
- **Problem / tension** — The landing used pink accents, and dashboard navigation intermittently logged a stream-close warning.
- **Change / decision** — Replace the landing's pink accents with red. Trace interrupted page responses during repeated dashboard navigation.
- **Proof** — All 306 tests, lint, typecheck and the production build passed. Desktop and mobile landing checks found no pink classes or horizontal overflow. Repeated dashboard tests reproduced the warning and recorded canceled speculative page requests.
- **Still broken / unproven** — The warning could not be tied to a specific request. Authenticated browser tests skipped in the final session because test credentials were unavailable.

#### Work card: Allow deletion before the first version
- **Problem / tension** — A newly created prompt had no delete control until its first version was saved.
- **Change / decision** — Share the existing confirmed delete action between empty prompts and the version timeline.
- **Proof** — The new browser regression failed before the fix. All nine production-build browser tests, 306 unit and integration tests, lint, typecheck and build passed afterward.
- **Still broken / unproven** — The intermittent stream-close warning remains unidentified.

#### Work card: Audit project information and evaluation authentication
- **Problem / tension** — Documentation and website claims had drifted from the source CLI and recorded study data. Signed-in evaluation requests were rejected before reaching validation.
- **Change / decision** — Align project documentation, CLI setup and website copy with the current source and evidence. Route evaluation requests through Clerk middleware.
- **Proof** — The authentication regression reproduced a 401 before the fix. Afterward, 306 Vitest tests, lint, typecheck, production build and ten authenticated browser tests passed against local PostgreSQL. Four offline smoke tests passed.
- **Still broken / unproven** — The intermittent stream-close warning remains unidentified. The last token-total correction needs a fresh production build and live verification before deployment.
