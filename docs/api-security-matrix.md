# API Security Matrix

| Route | Method | Authentication | Required Scope | Rate Limit | Resource Isolation | Failure Behavior |
|-------|--------|----------------|----------------|------------|--------------------|------------------|
| `/api/v1/prompts` | `GET` | Bearer API Key | `prompts:read` | 60 req/min (in-process fallback when Redis is unset) | Owner-scoped query (`ownerId`) | Generic 404 on missing/other-tenant prompt |
| `/api/v1/prompts` | `POST` | Bearer API Key | `prompts:write` | 60 req/min (in-process fallback when Redis is unset) | Bound to `ownerId` from key | Fails closed on invalid key or payload (401 / 400) |
| `/api/v1/prompts/[id]/latest` | `GET` | Bearer API Key | `prompts:read` | 60 req/min (in-process fallback when Redis is unset) | Generic 404 on cross-tenant read | Degrades gracefully on Redis outage |
| `/api/v1/prompts/[id]/versions` | `POST` | Bearer API Key | `versions:write` | 60 req/min standard; 20 req/min for expensive mutations | Generic 404 on cross-tenant update | Fails closed (429 / 503 Retry-After) |
| `/api/v1/*` | `OPTIONS` | None (Preflight) | None | N/A | None (CORS Headers) | 204 No Content |
| `/api/evals/run`, `/compare`, `/judge-check`, `/bisect` | `POST` | Clerk session (`getAuthUserId()`) | Owner session | User + route rate limits | Owner-scoped `DbStorageAdapter` (`ownerId`) | 401 Unauthorized / 404 Not Found / NDJSON error event |
| `/.well-known/security.txt` | `GET` | None (Public) | None | N/A | None (RFC 9116) | 200 OK |
| `/api/status` | `GET` | None (Public) | None | 60 req/min/IP | None | Fail-open |

---

## Security Invariants
- **Authentication**: Strict `Bearer gfp_live_<32 hex chars>` format parsing. High entropy 128-bit key hashing via SHA-256 indexed lookup (`keyLookupHash`).
- **Revocation & Expiration**: Soft-revoked (`revokedAt IS NOT NULL`) and expired (`expiresAt <= NOW()`) keys fail closed with generic 401 Unauthorized responses.
- **Throttled DB Writes**: `lastUsedAt` updates occur at most once per 10-minute window per key to eliminate DB write amplification.
- **Quota Protection**: Maximum 10 active API keys per user enforced server-side.
