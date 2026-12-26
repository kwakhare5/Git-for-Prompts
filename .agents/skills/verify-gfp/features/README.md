# Feature map — Git for Prompts

User-facing feature index for `verify-gfp`. Each file covers one feature from the user's point of view with exact routes/commands, driving recipes, and known gotchas.

| Feature | File | Surface | Primary entry points |
|---|---|---|---|
| Landing & auth | [`landing-and-auth.md`](landing-and-auth.md) | Web | `/`, `/sign-in`, `/sign-up`, `POST /api/evals/*` (unauth guard) |
| Dashboard & prompts | [`dashboard-and-prompts.md`](dashboard-and-prompts.md) | Web | `/dashboard`, `/dashboard/new`, `/dashboard/prompts/[id]` |
| Editor & diff | [`editor-and-diff.md`](editor-and-diff.md) | Web | `/dashboard/prompts/[id]/edit`, `/dashboard/prompts/[id]/diff` |
| Eval studio | [`eval-studio.md`](eval-studio.md) | Web | `/tests`, `/compare`, `/judge-check`, `/bisect` |
| Local CLI | [`cli-local.md`](cli-local.md) | CLI | `gitforprompts` (`init`, `add`, `list`, `history`, `diff`, `test-add`, `test-import`, `split`, `run`, `compare`, `label`, `judge-check`, `bisect`) |
