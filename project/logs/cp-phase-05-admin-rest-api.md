# CP-Phase-05 Log — Admin REST Control API & OAuth Callback Routes

- **Date:** `2026-12-17`
- **Status:** `COMPLETED`
- **Scope Lock:** `src/admin/routes.ts` (new), `src/index.ts`, `src/storage/d1.ts`, `server.ts` (`d1.ts` & `server.ts` already exported all required queries from `CP-Phase-01`/`04`)

## What Was Implemented

1. **`src/admin/routes.ts` (`createAdminApiRoutes`):**
   - Protected `/api/admin/*` routes with `requireAdminSession` (HMAC session cookie + Origin/Referer mutation check).
   - `GET /api/admin/overview`: Returns server/group/tool counts, auth-mode breakdown, group list, and authenticated gateway endpoints (`/mcp`, `/sse`, and `/api/oauth/callback`).
   - `GET /api/admin/servers`: Supports `?group=`, `?authType=`, and case-insensitive `?q=` search across aliases, groups, descriptions, URLs, and tool names; returns `McpServerPublicInfo[]` + full group summary counts.
   - `POST /api/admin/servers`: Zod-validated creation for `none`, `bearer`, and `oauth2` (`client_credentials` or `authorization_code` PKCE) servers with SSRF URL validation, duplicate alias `409` check, AES-GCM encryption at rest, and automatic connection test/tool discovery where applicable.
   - `PATCH /api/admin/servers/:alias`: Updates alias (with `409` conflict guard), group, description, SSRF-validated URL, transport, auth mode/credentials (preserving omitted Bearer/OAuth client secrets on edit), and optional `refreshTools`.
   - `POST /api/admin/servers/:alias/test`: Runs live handshake via `discoverRemoteMcpForRecord` and syncs cached tool schemas + resolved transport to D1.
   - `DELETE /api/admin/servers/:alias`: Permanently deletes a registered server.
   - `POST /api/admin/servers/:alias/oauth/start`: Issues immediate `client_credentials` token + tool sync or saves one-time PKCE `oauth_states` and returns `authorizeUrl` for `authorization_code`.
   - `GET /api/oauth/callback`: Verifies admin session, consumes one-time `oauth_states` record (`consumeOAuthState`), handles provider errors safely, exchanges `code` + PKCE `code_verifier` for encrypted tokens, syncs tools, and returns CSP-restricted self-contained HTML with `data-*` attribute `postMessage`.
   - `GET /api/admin/logs` & `GET /api/admin/r2`: Exposes sanitized `execution_logs` and paginated R2 offloaded output inspection via `readR2Output`.
2. **`src/index.ts`:**
   - Mounted `app.route("/", createAdminApiRoutes())` after public `/api/admin/session|setup|login|logout` endpoints and before `/:secret/*` middleware.

## Verification Proof
- `npm run build` (`tsc --noEmit`): PASS (`0` errors)
- `npm run lint` (`tsc --noEmit`): PASS (`0` errors)
- `npm test` (`vitest run`): PASS (`6 / 6` files, `50 / 50` tests)
- Live & `app.request` checks verified `401` on unauthenticated `/api/admin/overview` and `/api/oauth/callback`, `200` on authenticated overview, and `400` SSRF block on `127.0.0.1`.
