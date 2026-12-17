# CP-Phase-02 Log — Admin Authentication & HMAC Signed Session Middleware

- **Date:** `2026-12-17`
- **Status:** `COMPLETED`
- **Scope Lock:** `src/types.ts`, `src/utils/crypto.ts`, `src/admin/auth.ts`, `src/index.ts`, `.env.example`, `server.ts` (`buildNodeEnv` only)

## What Was Implemented

1. **`src/types.ts`, `.env.example`, `server.ts` (`buildNodeEnv`):**
   - Added optional `ADMIN_USERNAME`, `ADMIN_PASSWORD`, and `ALLOW_ADMIN_SETUP` environment bindings.
   - Configured Node bootstrap (`server.ts`) to read `ADMIN_USERNAME` (default `"admin"`) and `ADMIN_PASSWORD` from `process.env`, enabling first-run setup (`/api/admin/setup`) only when `ADMIN_PASSWORD` is unset.
2. **`src/utils/crypto.ts`:**
   - Added `signSessionToken` & `verifySessionToken` (Web Crypto HMAC-SHA256 + base64url + `constantTimeEqual` signature verification + expiration validation).
   - Added `hashPasswordPbkdf2` & `verifyPasswordPbkdf2` (`PBKDF2`, `SHA-256`, `100,000` iterations, 16-byte random salt).
3. **`src/admin/auth.ts`:**
   - Implemented `handleAdminSession`, `handleAdminSetup`, `handleAdminLogin`, `handleAdminLogout`, and `requireAdminSession`.
   - Added sliding-window brute-force limiter (max 10 failures per 5 min -> `429` + `Retry-After`), Origin/Referer CSRF check (`403`), and HTTPS/iframe-compatible `HttpOnly` cookie attributes (`Secure; SameSite=None; Partitioned` over HTTPS, `SameSite=Lax` over local HTTP).
4. **`src/index.ts`:**
   - Mounted `/api/admin/session`, `/api/admin/setup`, `/api/admin/login`, and `/api/admin/logout` with a 1 MiB body-size cap.
   - Guarded `/:secret/*` middleware to pass `/api/` routes through cleanly without breaking stealth `404` or MCP routes.
   - Added `c.env.ADMIN_PASSWORD` to `app.onError` redaction list.

## Verification Proof
- `npm run build`: PASS (`0` errors)
- `npm run lint`: PASS (`0` errors)
- `npm test`: PASS (`6 / 6` files, `50 / 50` tests)
- Live HTTP smoke check (`127.0.0.1:3000`): `/health`, `/api/admin/session`, `/api/admin/login`, and MCP `initialize` verified.
