# API Security Matrix

| Route | Method | Authentication | Rate Limit | Resource Isolation | Failure Behavior |
|-------|--------|----------------|------------|--------------------|------------------|
| `/api/evals/run`, `/api/evals/compare`, `/api/evals/judge-check`, `/api/evals/bisect` | `POST` | Clerk session in production | 20 requests/min per user across evaluation routes | Owner-scoped Drizzle queries (`src/db/queries.ts`) and one active evaluation per prompt | 401 without auth, 400 for invalid input/settings, 404 for missing or unowned resources, 409 if an evaluation is active, 429 when rate limited. Errors after streaming starts use an NDJSON error event |
| `/.well-known/security.txt` | `GET` | None (Public) | N/A | None (RFC 9116) | 200 OK |

---

## Security Invariants
- All evaluation routes authenticate the caller via Clerk (`getAuthUserId()`), verify prompt ownership and settings via `src/db/queries.ts`, and acquire a per-prompt `evaluation_leases` lock before running model requests.
- Evaluation routes enforce a 20 req/min per-user sliding-window in-memory rate limit (`src/lib/rate-limit.ts`).
