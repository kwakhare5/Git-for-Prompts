# API Security Matrix

| Route | Method | Authentication | Required Scope | Rate Limit | Resource Isolation | Failure Behavior |
|-------|--------|----------------|----------------|------------|--------------------|------------------|
| `/api/v1/prompts` | `GET` | Bearer API key | `prompts:read` | 60 req/min per IP | Owner-scoped name lookup | 400 without `name`, 404 when no owned prompt matches |
| `/api/v1/prompts` | `POST` | Bearer API key | `prompts:write` | 60 req/min per IP | Owner comes from the key | 400 for an invalid body, 409 for an existing name owned by the caller |
| `/api/v1/prompts/[id]/latest` | `GET` | Bearer API key | `prompts:read` | 60 req/min per IP | Owner checked before returning the version | 400 for an invalid ID, 404 for a missing or unowned prompt or a prompt with no versions |
| `/api/v1/prompts/[id]/versions` | `POST` | Bearer API key | `versions:write` | 60 req/min per IP and 20 version creations/min per key | Owner checked before writing the version | 400 for invalid input, 404 for a missing or unowned prompt. The expensive rate-limit check returns 429 when blocked or 503 if it throws |
| `/api/v1/*` | `OPTIONS` | None (Preflight) | None | N/A | None (CORS Headers) | 204 No Content |
| `/api/evals/run`, `/api/evals/compare`, `/api/evals/judge-check`, `/api/evals/bisect` | `POST` | Clerk session in production | Owner session | 20 requests/min per user across evaluation routes | Owner-scoped `PostgresStorageAdapter` and one active evaluation per prompt | 401 without auth, 400 for invalid input, 404 for missing or unowned resources, 409 if an evaluation is active, 429 when rate limited. Errors after streaming starts use an NDJSON error event |
| `/.well-known/security.txt` | `GET` | None (Public) | None | N/A | None (RFC 9116) | 200 OK |
| `/api/status` | `GET`, `POST` | None (Public) | None | None in the handler | None | 200 with a status and timestamp. This is a liveness check |

---

## Security Invariants
- The server generates 128-bit `gfp_live_` keys and uses a SHA-256 hash for indexed lookup. Missing, invalid, revoked, or expired keys return 401. A valid key missing the required scope returns 403.
- Rate limits use Upstash when configured and fall back to per-process counts when Redis credentials are absent. If a configured Redis service is unavailable, the standard limit falls back to per-process counts and expensive operations fail closed.
- `lastUsedAt` updates occur at most once per 10-minute window per key. Key creation checks a per-user limit of 10 unrevoked keys, including expired keys until revoked.
