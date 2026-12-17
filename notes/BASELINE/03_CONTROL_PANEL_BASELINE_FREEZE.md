# BASELINE-03 — Control Panel + Multi-Auth Release Baseline Freeze (`mcp-nexus`)

- **Baseline ID:** `BASELINE-03`
- **Freeze Timestamp:** `2026-12-17`
- **Status:** **ACTIVE CANONICAL BASELINE (Supersedes `BASELINE-02`)**
- **Initiative Completed:** `CP-Phase-01` through `CP-Phase-07` (`7 / 7` phases completed)

---

## 1. Frozen Architecture Snapshot

1. **Web Control Panel (`/admin`) & Auth:**
   - `src/admin/auth.ts`: Constant-time `ADMIN_PASSWORD` / PBKDF2-SHA256 one-time setup (`ALLOW_ADMIN_SETUP=true`), HMAC-SHA256 signed `HttpOnly` cookie (`mcp_nexus_admin`), sliding-window brute-force rate limiter (`429`), and Origin/Referer CSRF check (`403`).
   - `src/admin/routes.ts`: Authenticated Control API (`/api/admin/overview`, `/api/admin/servers`, `/api/admin/servers/:alias`, `/api/admin/servers/:alias/test`, `/api/admin/servers/:alias/oauth/start`, `/api/admin/logs`, `/api/admin/r2`) + `/api/oauth/callback` (PKCE code exchange, token encryption, tool sync).
   - `src/admin/ui.ts`: Self-contained zero-CDN responsive dashboard guarded by `ADMIN_PANEL_CSP` and XSS-safe DOM rendering.
   - `src/index.ts`: Mounts `/admin`, browser `GET /` -> `302 /admin`, `/api/admin/*`, `/api/oauth/callback`, `/:secret/mcp`, `/:secret/sse`, and `/health`.
2. **Multi-Auth Proxy & AI Agent Meta-Tools:**
   - `src/proxy/oauth.ts`: OAuth 2.0 `authorization_code` (`PKCE S256`) + `client_credentials` + automatic 60s pre-expiry refresh rotation, SSRF-validated auth/token URLs, unified `resolveServerAuthHeader`.
   - `src/server.ts`: 6 Master Meta-Tools (`connect_mcp`, `edit_mcp`, `list_mcps`, `call_tool`, `disconnect_mcp`, `read_r2_output`) with group management, descriptions, `authType`, OAuth execution support, and secret scrubbing.
3. **Storage & Node.js Runtime:**
   - `schema.sql` & `src/storage/d1.ts`: `mcp_servers` (`group_name`, `description`, `auth_type`, encrypted OAuth config/tokens, `oauth_expires_at`), `oauth_states`, `execution_logs`.
   - `server.ts`: `@hono/node-server` runtime on `0.0.0.0:3000` with in-memory D1/R2 stubs plus optional atomic JSON snapshot persistence (`MCP_NEXUS_DATA_FILE`, mode `0o600`).

---

## 2. Verification Baseline At Freeze

- **TypeScript Build (`tsc --noEmit`):** PASS (`0` errors)
- **Lint (`npm run lint`):** PASS (`0` errors)
- **Test Suite (`npm test`):** PASS (`8 / 8` test files, `61 / 61` tests passed)
  - `tests/crypto.test.ts` (`5`)
  - `tests/d1.test.ts` (`5`)
  - `tests/r2.test.ts` (`4`)
  - `tests/transport.test.ts` (`28`)
  - `tests/index.test.ts` (`6`)
  - `tests/server.test.ts` (`5`)
  - `tests/oauth.test.ts` (`5`)
  - `tests/admin.test.ts` (`3`)
- **Zero Node.js Built-ins in `src/`:** Verified via grep (`ZERO_NODE_BUILTINS_IN_SRC`).
- **Browser UI Verification (Playwright Headless Chromium):** Verified desktop (`1440x900`) and mobile (`390x844`) with `0` console errors and `0px` horizontal overflow.
