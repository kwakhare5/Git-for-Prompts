# API Security Matrix

| Route | Method | Authentication | Required Scope | Rate Limit | Resource Isolation | Failure Behavior |
|-------|--------|----------------|----------------|------------|--------------------|------------------|
| `/api/v1/prompts/[id]/latest` | `GET` | Bearer API Key | `prompts:read` | 60 req/min (in-process fallback when Redis is unset) | Generic 404 on cross-tenant read | Degrades gracefully |
| `/api/v1/prompts/[id]/versions` | `POST` | Bearer API Key | `versions:write` | 60 req/min standard; 20 req/min for expensive mutations | Generic 404 on cross-tenant update | Fails closed (429 / 503 Retry-After) |
| `/api/v1/openapi.json` | `GET` | None (Public CORS) | None | 60 req/min/IP | None (Public Spec) | Fail-open |
| `/api/v1/*` | `OPTIONS` | None (Preflight) | None | N/A | None (CORS Headers) | 204 No Content |
| `/.well-known/security.txt` | `GET` | None (Public) | None | N/A | None (RFC 9116) | 200 OK |
| `/api/status` | `GET` | None (Public) | None | 60 req/min/IP | None | Fail-open |
| `/api/cron/*` | `GET` | Cron Bearer Secret | None | N/A (Cron) | Admin | Fail-closed (401 Unauthorized) |

---

## Security Invariants
- **Authentication**: Strict `Bearer gfp_live_<32 hex chars>` format parsing. High entropy 128-bit key hashing via SHA-256 indexed lookup (`keyLookupHash`).
- **Revocation & Expiration**: Soft-revoked (`revokedAt IS NOT NULL`) and expired (`expiresAt <= NOW()`) keys fail closed with generic 401 Unauthorized responses.
- **Throttled DB Writes**: `lastUsedAt` updates occur at most once per 10-minute window per key to eliminate DB write amplification.
- **Quota Protection**: Maximum 10 active API keys per user enforced server-side.
