# API Security Matrix

| Route | Method | Authentication | Rate Limit | Resource Isolation | Failure Behavior |
|-------|--------|----------------|------------|--------------------|------------------|
| `/api/evals/run`, `/api/evals/compare`, `/api/evals/judge-check`, `/api/evals/bisect` | `POST` | Clerk session in production | 20 requests/min per user across evaluation routes | Owner-scoped `PostgresStorageAdapter` and one active evaluation per prompt | 401 without auth, 400 for invalid input, 404 for missing or unowned resources, 409 if an evaluation is active, 429 when rate limited. Errors after streaming starts use an NDJSON error event |
| `/.well-known/security.txt` | `GET` | None (Public) | N/A | None (RFC 9116) | 200 OK |
| `/api/status` | `GET`, `POST` | None (Public) | None in the handler | None | 200 with a status and timestamp. This is a liveness check |

---

## Security Invariants
- All evaluation routes authenticate the caller via Clerk (`getAuthUserId()`), verify prompt ownership via `PostgresStorageAdapter`, and acquire a per-prompt `evaluation_leases` lock before running model requests.
- Rate limits use Upstash when configured and fall back to per-process counts when Redis credentials are absent. If a configured Redis service is unavailable, the standard limit falls back to per-process counts and expensive operations fail closed.
