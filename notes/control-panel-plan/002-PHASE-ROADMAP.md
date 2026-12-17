# 002 — A–Z Step-by-Step Control Panel & Multi-Auth Roadmap (`mcp-nexus`)

- **Baseline Reference:** `BASELINE-02` (`notes/BASELINE/02_NODE_CONTROL_PANEL_PRE_UPDATE_BASELINE.md`)
- **Source Audit:** `notes/control-panel-plan/001-FORENSIC-GAP-AUDIT.md`
- **Architecture Contract:** `notes/control-panel-plan/006-ARCHITECTURE-AND-SYNC-CONTRACT.md`
- **Total Phases:** `7` (`CP-Phase-01` through `CP-Phase-07`)
- **Execution Policy:** Strict sequential execution. One phase per cycle. Never modify files outside the active phase's **Scope Lock**. Run `npm run typecheck && npm test` before marking any phase `COMPLETED`.

---

## Roadmap Overview

| Phase | Title | Audit Findings | Status |
| --- | --- | --- | --- |
| **CP-Phase-01** | Schema, Domain Types & Group/Logs D1 Storage | `CP-F01`, `CP-F07` | `COMPLETED` |
| **CP-Phase-02** | Admin Authentication & HMAC Signed Session Middleware | `CP-F02` | `COMPLETED` |
| **CP-Phase-03** | Multi-Auth Proxy Engine (None / Bearer / OAuth 2.0 + PKCE + Refresh) | `CP-F03` | `COMPLETED` |
| **CP-Phase-04** | AI Agent Full-Parity Meta-Tools (`connect_mcp`, `edit_mcp`, `list_mcps` + `group`) | `CP-F04` | `COMPLETED` |
| **CP-Phase-05** | Admin REST Control API & OAuth Callback Routes | `CP-F05`, `CP-F07` | `COMPLETED` |
| **CP-Phase-06** | Compact, Professional Web Control Panel UI (`/admin`) | `CP-F06` | `COMPLETED` |
| **CP-Phase-07** | Regression Tests, Persistence Durability & Docs/Project Sync | `CP-F08`, `CP-F09` | `COMPLETED` |

---

## CP-Phase-01: Schema, Domain Types & Group/Logs D1 Storage
- **Objective:** Extend the database schema, TypeScript domain interfaces, D1 query layer, and `server.ts` in-memory D1 stub to support `group_name`, `description`, `auth_type` (`none` | `bearer` | `oauth2`), encrypted OAuth 2.0 config/tokens, `oauth_states`, and `listExecutionLogs`.
- **Audit IDs:** `CP-F01`, `CP-F07`
- **EXACT SCOPE LOCK:**
  - **Allowed Code Files:** `schema.sql`, `src/types.ts`, `src/storage/d1.ts`, `server.ts` (`createInMemoryD1` only)
  - **Allowed Doc/Log Files:** `notes/control-panel-plan/*`, `project/**`
  - **Strictly Untouched:** `src/index.ts`, `src/server.ts`, `src/proxy/*`, `src/storage/r2.ts`, `src/utils/crypto.ts`, `tests/**`, `docs/**`
- **Implementation Steps:**
  1. Update `schema.sql` with `group_name`, `description`, `auth_type`, `encrypted_oauth_config`, `encrypted_oauth_tokens`, `oauth_expires_at` on `mcp_servers`, index `idx_mcp_servers_group`, and `oauth_states` table.
  2. Update `src/types.ts` with `AuthType`, `OAuth2GrantType`, `OAuth2Config`, `OAuth2TokenBundle`, `OAuthStatus`, `ExecutionLogRecord`, `AdminEnv` bindings, and updated `McpServerRecord` / `McpServerPublicInfo`.
  3. Update `src/storage/d1.ts` with backward-compatible defaults (`groupName = "General"`, `authType`), `updateMcpServerMeta`, `updateOAuthTokens`, `listGroups`, `listExecutionLogs`, and `saveOAuthState` / `consumeOAuthState`.
  4. Mirror all new columns and queries inside `createInMemoryD1()` in `server.ts`.
- **Verification:** `npm run typecheck && npm test` (`50/50` baseline tests continue passing).

---

## CP-Phase-02: Admin Authentication & HMAC Signed Session Middleware
- **Objective:** Add constant-time Admin Login/Logout, Web Crypto HMAC-SHA256 signed `HttpOnly` session cookies, brute-force rate limiting, and Origin/CSRF validation without breaking `/:secret/*` or introducing Node built-ins into `src/`.
- **Audit IDs:** `CP-F02`
- **EXACT SCOPE LOCK:**
  - **Allowed Code Files:** `src/types.ts` (if `ADMIN_*` env fields needed), `src/utils/crypto.ts`, `src/admin/auth.ts` (new), `src/index.ts` (mount `/api/admin/login`, `/api/admin/logout`, `/api/admin/session` only), `.env.example`, `server.ts` (`buildNodeEnv` only)
  - **Allowed Doc/Log Files:** `notes/control-panel-plan/*`, `project/**`
  - **Strictly Untouched:** `src/server.ts`, `src/proxy/*`, `src/storage/*`, `tests/**`, `docs/**`
- **Implementation Steps:**
  1. Add `ADMIN_USERNAME` and `ADMIN_PASSWORD` optional bindings to `Env` (`src/types.ts`), `.env.example`, and `buildNodeEnv()` in `server.ts` (with clear dev warning + fallback when unset in local dev).
  2. Add `signSessionToken(payload, secret)` and `verifySessionToken(token, secret)` using Web Crypto HMAC-SHA256 + `constantTimeEqual` in `src/utils/crypto.ts`.
  3. Create `src/admin/auth.ts` with constant-time credential verification, sliding-window failed-attempt limiter, `HttpOnly; SameSite=Lax; Path=/` cookie helpers, `Origin` check for mutations, and `requireAdminSession` middleware.
  4. Mount `POST /api/admin/login`, `POST /api/admin/logout`, and `GET /api/admin/session` in `src/index.ts`.
- **Verification:** `npm run typecheck && npm test` (`50/50` passing) + manual `curl` login/session check on port `3000`.

---

## CP-Phase-03: Multi-Auth Proxy Engine (None / Bearer / OAuth 2.0)
- **Objective:** Build the SSRF-hardened OAuth 2.0 engine supporting `client_credentials` and `authorization_code` (with PKCE `S256` and automatic refresh token rotation) so remote MCP servers of all 3 auth types connect and execute seamlessly.
- **Audit IDs:** `CP-F03`
- **EXACT SCOPE LOCK:**
  - **Allowed Code Files:** `src/proxy/oauth.ts` (new), `src/proxy/transport.ts`, `src/proxy/client.ts`, `src/storage/d1.ts` (OAuth token persistence helpers only)
  - **Allowed Doc/Log Files:** `notes/control-panel-plan/*`, `project/**`
  - **Strictly Untouched:** `src/server.ts`, `src/index.ts`, `src/admin/*`, `src/storage/r2.ts`, `src/utils/crypto.ts`, `server.ts`, `tests/**`
- **Implementation Steps:**
  1. Create `src/proxy/oauth.ts` with:
     - `validateOAuthConfig(config)` (validates auth/token URLs via `validateRemoteMcpUrl` to prevent SSRF).
     - `generatePkcePair()` (`crypto.getRandomValues` + `SHA-256` `base64url`).
     - `buildAuthorizationUrl(...)` and `exchangeAuthorizationCode(...)`.
     - `fetchClientCredentialsToken(...)` and `refreshAccessToken(...)`.
     - `resolveServerAuthHeader(db, record, encryptionKey)` unifying `none`, `bearer`, and `oauth2` (auto-refreshing when within 60s of expiry and saving encrypted tokens back to D1).
  2. Ensure `src/proxy/transport.ts` and `src/proxy/client.ts` seamlessly handle `undefined` (`none`) and dynamic `Bearer <access_token>` headers while keeping `discoverRemoteMcp` / `executeRemoteTool` backward-compatible.
- **Verification:** `npm run typecheck && npm test` (`50/50` passing).

---

## CP-Phase-04: AI Agent Full-Parity Meta-Tools
- **Objective:** Give the AI agent full control over groups, descriptions, editing/renaming, and invoking OAuth 2.0 / Bearer / No-Auth servers, keeping bi-directional sync with the Control Panel 100% live.
- **Audit IDs:** `CP-F04`
- **EXACT SCOPE LOCK:**
  - **Allowed Code Files:** `src/server.ts`, `src/storage/d1.ts` (metadata update / group filter query helpers if needed)
  - **Allowed Doc/Log Files:** `notes/control-panel-plan/*`, `project/**`
  - **Strictly Untouched:** `src/index.ts`, `src/admin/*`, `src/proxy/*`, `src/storage/r2.ts`, `src/utils/crypto.ts`, `server.ts`, `tests/**`
- **Implementation Steps:**
  1. Update `connect_mcp` in `src/server.ts` with optional `group` (default `"General"`), `description` (optional), and `authType` (`"none" | "bearer" | "oauth2"`, auto-inferred from `authHeader` when omitted).
  2. Add `edit_mcp` meta-tool (`alias`, optional `newAlias`, `group`, `description`, `url`, `transport`, `authHeader`, `clearAuth`, `refreshTools`) so AI can rename aliases, move MCPs between groups, or update URLs/auth cleanly.
  3. Update `list_mcps` with optional `group?: string` filter and display `Group` & `Auth Mode` in output (while preserving exact backward compatibility for existing calls).
  4. Update `call_tool` to resolve outbound credentials via `resolveServerAuthHeader(...)` so OAuth 2.0 MCPs configured in the panel execute transparently in AI chat, and redact any decrypted OAuth token from errors.
- **Verification:** `npm run typecheck && npm test` (`50/50` passing) + Zod JSON-Schema validation check on all 6 tools.

---

## CP-Phase-05: Admin REST Control API & OAuth Callback Routes
- **Objective:** Expose authenticated JSON endpoints under `/api/admin/*` and `/api/oauth/callback` for managing servers, groups, live connection testing, OAuth 2.0 consent completion, execution logs, and R2 output inspection.
- **Audit IDs:** `CP-F05`, `CP-F07`
- **EXACT SCOPE LOCK:**
  - **Allowed Code Files:** `src/admin/routes.ts` (new), `src/index.ts` (mount admin API + OAuth callback routes), `src/storage/d1.ts` (minor query adjustments if needed), `server.ts` (`execution_logs` `SELECT` in `createInMemoryD1`)
  - **Allowed Doc/Log Files:** `notes/control-panel-plan/*`, `project/**`
  - **Strictly Untouched:** `src/server.ts`, `src/proxy/*`, `src/storage/r2.ts`, `src/utils/crypto.ts`, `tests/**`
- **Implementation Steps:**
  1. Create `src/admin/routes.ts` with Zod-validated handlers protected by `requireAdminSession`:
     - `GET /api/admin/overview` (counts, group list, sanitized gateway `/mcp` & `/sse` paths + `secretSlug` masked or toggleable strictly inside authenticated admin session).
     - `GET /api/admin/servers` (filter by `group`, `authType`, `q`).
     - `POST /api/admin/servers` (create/connect server: `none` / `bearer` / `oauth2`, auto-discover tools if credentials ready, or save OAuth config as `pending_oauth`).
     - `PATCH /api/admin/servers/:alias` (edit alias, group, description, url, transport, auth mode/credentials, `clearAuth`).
     - `POST /api/admin/servers/:alias/test` (live handshake + refresh cached tools).
     - `DELETE /api/admin/servers/:alias`.
     - `POST /api/admin/servers/:alias/oauth/start` (build PKCE authorize URL).
     - `GET /api/oauth/callback` (verify admin session + one-time `state`, exchange code, encrypt tokens, probe tools, return safe confirmation HTML).
     - `GET /api/admin/logs` & `GET /api/admin/r2` (read offloaded output chunks).
  2. Mount routes in `src/index.ts` before `/:secret/*` and `app.notFound` so `/api/*` never collides with `/:secret/*`!
- **Verification:** `npm run typecheck && npm test` (`50/50` passing).

---

## CP-Phase-06: Compact, Professional Web Control Panel UI (`/admin`)
- **Objective:** Build a fast, clean, responsive, zero-dependency Control Panel UI served at `/admin` (with browser `GET /` redirecting to `/admin`) matching the layout spec in `006-ARCHITECTURE-AND-SYNC-CONTRACT.md`.
- **Audit IDs:** `CP-F06`
- **EXACT SCOPE LOCK:**
  - **Allowed Code Files:** `src/admin/ui.ts` (new), `src/index.ts` (mount `GET /admin`, `GET /` HTML redirect, CSP header for `/admin` HTML only)
  - **Allowed Doc/Log Files:** `notes/control-panel-plan/*`, `project/**`
  - **Strictly Untouched:** `src/server.ts`, `src/proxy/*`, `src/storage/*`, `src/utils/crypto.ts`, `server.ts`, `tests/**`
- **Implementation Steps:**
  1. Build `src/admin/ui.ts` returning self-contained HTML + embedded CSS + vanilla JS (zero CDN calls, strict XSS escaping via `textContent` / DOM builders, responsive dark/light neutral precision dashboard aesthetic).
  2. Wire Login view, Master MCP URL copy widget, Group sidebar/filter pills, Server cards/table, Add/Edit Modal (`No Auth` / `Bearer` / `OAuth 2.0`), OAuth popup/redirect trigger, Live Test/Refresh action, and Tools & Execution Logs + R2 Inspector drawer.
  3. Mount `GET /admin` and browser-only `GET /` redirect (`Accept: text/html` -> `/admin`, API clients -> `404`) in `src/index.ts`.
- **Verification:** `npm run typecheck && npm test` + real browser Playwright inspection (`computer-use`) across desktop & mobile viewports, login, group creation, server CRUD, and error states.

---

## CP-Phase-07: Regression Tests, Persistence Durability & Docs/Project Sync
- **Objective:** Add full automated test coverage for all new modules, add optional durable local persistence in `server.ts` (plus Cloud SQL / D1 migration parity guide), and update `project/` and `docs/` to match 100% of implemented code.
- **Audit IDs:** `CP-F08`, `CP-F09`
- **EXACT SCOPE LOCK:**
  - **Allowed Code Files:** `server.ts` (optional local JSON snapshot persistence for Node dev if enabled), `tests/**`
  - **Allowed Doc/Log Files:** `docs/**`, `project/**`, `notes/**`
  - **Strictly Untouched:** `src/**` (unless a verified bug is uncovered by new tests, logged explicitly)
- **Implementation Steps:**
  1. Create `tests/admin.test.ts` (login, signed session, rate limiting, CSRF/Origin check, `/api/admin/servers` CRUD, group filtering, logs, `/admin` HTML shell without secret leaks).
  2. Create `tests/oauth.test.ts` (client credentials, PKCE URL/code exchange, auto-refresh, SSRF guard on OAuth URLs, redaction).
  3. Expand `tests/server.test.ts` (`edit_mcp`, `group` filtering in `list_mcps`, `call_tool` using OAuth 2.0 token).
  4. Add optional durable local state persistence in `server.ts` (and verify Cloud SQL / Cloudflare D1 parity).
  5. Update `project/` internal encyclopedia and `docs/` user/operator guides (`README.md` and `MANIFEST.md` in all folders) and freeze `BASELINE-03`.
- **Verification:** `npm run build && npm run lint && npm test` (`100%` pass) + end-to-end Playwright browser verification.
