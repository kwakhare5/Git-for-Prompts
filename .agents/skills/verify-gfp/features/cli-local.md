# Local CLI (`gitforprompts`)

## Sub-features
- Local-first SQLite prompt manager (`.gitforprompts/bundles.db` via `sql.js`) with single-writer project lock (`writer-lock.ts`).
- Versioning: `init`, `add` (`--file`, `--content`, `--bundle`, `--message`), `list`, `history`, `diff`.
- Test sets: `test-add`, `test-import` (JSON/CSV), `split` (`--seed`, `--force`).
- Evaluation (live provider or local Ollama): `run`, `compare`, `label`, `judge-check`, `bisect`.
- Standalone Grocer smoke harness: `studies/grocer/smoke.mjs` + offline tests `studies/grocer/smoke.test.mjs`.

## How to get to it (user POV)
- Run `node packages/cli/dist/index.js <command>` inside a project directory initialized with `init`.

## Driving it in an isolated temp directory
```powershell
$cli = Resolve-Path 'packages\cli\dist\index.js'
$tmp = Join-Path $env:TEMP ("gfp-cli-verify-" + [guid]::NewGuid().ToString('N').Substring(0,8))
New-Item -ItemType Directory -Path $tmp | Out-Null
Push-Location $tmp
try {
  node $cli init
  node $cli add demo "You classify {{input}}" -m "v1"
  node $cli add demo "You classify {{input}} as JSON" -m "v2"
  node $cli list
  node $cli history demo
  node $cli diff demo 1 2
} finally {
  Pop-Location
  Remove-Item -Recurse -Force $tmp
}
```
- Offline regression tests: `pnpm test` (`packages/cli/src/__tests__/*.test.ts`) and `node --test studies/grocer/smoke.test.mjs`.

## Gotchas
- Always pass `--bundle <path>` when adding a `.bundle.json` file; passing a positional path stores the literal path string as prompt content.
- The bulk import command is `test-import` (with a hyphen), not `test import`.
- Never run verification drives against the repo's real `.gitforprompts/bundles.db`; always use an isolated temp dir.
- A writer lock left by a crashed PID clears on the next writer if the PID is dead; if a PID was reused, inspect `.gitforprompts/` before clearing manually.
