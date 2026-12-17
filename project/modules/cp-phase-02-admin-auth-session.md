# CP-Phase-02 Module Breakdown — Admin Auth & Session Security

## 1. `src/utils/crypto.ts` (Session & Password Extensions)
- `signSessionToken(payload, secret)` / `verifySessionToken(token, secret)`: Stateless HMAC-SHA256 tokens signed with `ENCRYPTION_KEY`, verified via `constantTimeEqual`, checking `exp > Date.now()`.
- `hashPasswordPbkdf2(password)` / `verifyPasswordPbkdf2(password, storedHash)`: 100k-iteration PBKDF2-SHA256 password hashing/verification using Web Crypto `crypto.subtle` (zero Node built-ins).

## 2. `src/admin/auth.ts`
- `handleAdminSession`: Reports `{ authenticated, username, setupRequired, configured }` without leaking credentials.
- `handleAdminSetup`: One-time bootstrap claim endpoint active only when `ALLOW_ADMIN_SETUP === "true"` and `ADMIN_PASSWORD` is unset.
- `handleAdminLogin`: Rate-limited (`10` failures / `5` min), constant-time credential check, issues `mcp_nexus_admin` `HttpOnly` cookie.
- `handleAdminLogout`: Clears `mcp_nexus_admin` cookie.
- `requireAdminSession`: Protects `/api/admin/*` routes, verifying `Origin`/`Referer` on state-changing mutations and validating cookie or `Bearer` session tokens.

## 3. `src/index.ts` (Admin Auth Mount)
- Enforces `1 MiB` `Content-Length` limit on `/api/admin/*` and mounts `/api/admin/session`, `/api/admin/setup`, `/api/admin/login`, `/api/admin/logout` prior to `/:secret/*`.
