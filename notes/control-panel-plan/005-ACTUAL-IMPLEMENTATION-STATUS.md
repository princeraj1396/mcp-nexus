# 005 — Actual Implementation Status Tracker (`mcp-nexus` Control Panel + Multi-Auth)

- **Baseline Reference:** `BASELINE-02` (`notes/BASELINE/02_NODE_CONTROL_PANEL_PRE_UPDATE_BASELINE.md`)
- **Last Updated:** `2026-12-17`

---

## 1. Currently Working Features (Verified at `BASELINE-02`)

| Feature / Capability | Implementation Path | Verification Status |
| --- | --- | --- |
| Node.js HTTP Server on `0.0.0.0:3000` (`@hono/node-server` + `tsx`) | `server.ts:212-227` | Verified live (`GET /health` & MCP `initialize` 200 OK) |
| Public `/health` endpoint (`GET /health`) | `src/index.ts:42-44` | Verified live & tested (`tests/index.test.ts`) |
| Global HTTP Security Headers (`nosniff`, `no-referrer`, `no-store` for non-SSE) | `src/index.ts:11-39` | Verified live & tested (`tests/index.test.ts`) |
| Constant-time secret-path auth middleware (`/:secret/*`) | `src/index.ts:47-56`, `src/utils/crypto.ts:106-117` | Verified live & tested (`tests/index.test.ts`) |
| 1 MiB `Content-Length` Guard (`413`) on `/:secret/*` | `src/index.ts:9`, `58-67` | Tested (`tests/index.test.ts`) |
| Stateless Master MCP Server on `/:secret/mcp` and `/:secret/sse` | `src/index.ts:72-117` | Verified live & tested (`tests/index.test.ts`) |
| 5 Master MCP Meta-Tools (`connect_mcp`, `list_mcps`, `call_tool`, `disconnect_mcp`, `read_r2_output`) | `src/server.ts:73-527` | Tested (`tests/server.test.ts`) |
| AES-256-GCM credential encryption & constant-time comparison & secret redaction | `src/utils/crypto.ts:32-153` | Tested (`tests/crypto.test.ts`) |
| Credential preservation on `connect_mcp` reconnect (`clearAuth`) | `src/server.ts:115-159` | Tested (`tests/server.test.ts`) |
| SSRF URL & Redirect Guard (IPv4/CGNAT/multicast/IPv6 + `createSafeFetch`) | `src/proxy/transport.ts:24-249` | Tested (`tests/transport.test.ts`) |
| Dual-Transport Auto-Detection (Streamable HTTP -> SSE fallback) & timeouts (`12s`/`15s`/`25s`) | `src/proxy/transport.ts:251-362`, `src/proxy/client.ts:13-152` | Typechecked & tested |
| D1 `mcp_servers` CRUD + non-blocking `execution_logs` writer | `src/storage/d1.ts:42-175` | Tested (`tests/d1.test.ts`) |
| In-memory D1 & R2 stubs for Node.js runtime | `server.ts:12-178` | Verified live (ephemeral in RAM) |
| R2 payload offloading (`>15,000` chars) & paginated reader with `10 MiB` OOM guard | `src/storage/r2.ts:48-146` | Tested (`tests/r2.test.ts`) |
| TypeScript strict compilation (`npm run build` / `npm run lint`) & Vitest (`50/50`) | `package.json`, `tsconfig.json`, `vitest.config.ts` | Passing (`0` errors, `50/50` tests) |

---

## 2. Working Features Added After Each Phase

- **Baseline (`BASELINE-02`):** Headless Master MCP Gateway running on Node.js (`0.0.0.0:3000`) with 5 meta-tools, Bearer/header auth encryption, SSRF guard, R2 offloading, and 50 passing tests.
- **After `CP-Phase-01` (`COMPLETED`):**
  - Extended `schema.sql` (`mcp_servers` group/description/auth_type/OAuth columns + `oauth_states` table + indexes).
  - Extended `src/types.ts` with `AuthType`, `OAuth2Config`, `OAuth2TokenBundle`, `OAuthStatus`, `McpGroupSummary`, `ExecutionLogRecord`, and `OAuthStateRecord`.
  - Added `normalizeGroupName`, `updateMcpServerMeta`, `updateOAuthTokens`, `listMcpServers({ group })`, `listGroups`, `listExecutionLogs`, `saveOAuthState`, and `consumeOAuthState` in `src/storage/d1.ts` (and mirrored them in `server.ts` `createInMemoryD1` with `UNIQUE` alias rename enforcement).
- **After `CP-Phase-02` (`COMPLETED`):**
  - Added `ADMIN_USERNAME`, `ADMIN_PASSWORD`, and `ALLOW_ADMIN_SETUP` bindings in `src/types.ts`, `.env.example`, and `server.ts`.
  - Added Web Crypto HMAC-SHA256 `signSessionToken` / `verifySessionToken` and PBKDF2-SHA256 `hashPasswordPbkdf2` / `verifyPasswordPbkdf2` in `src/utils/crypto.ts`.
  - Implemented `src/admin/auth.ts` (constant-time login, one-time first-run setup when env password unset, brute-force rate limiting, Origin/Referer CSRF check, `HttpOnly` signed session cookie, and `requireAdminSession`).
  - Mounted `/api/admin/session`, `/api/admin/setup`, `/api/admin/login`, and `/api/admin/logout` in `src/index.ts`.
- **After `CP-Phase-03` (`COMPLETED`):**
  - Created `src/proxy/oauth.ts` with Web Crypto PKCE (`S256`), SSRF-validated `validateOAuthConfig` & `buildAuthorizationUrl`, `12s`-timed token exchange/client-credentials/refresh requests via `createSafeFetch`, and `resolveServerAuthHeader` supporting `none`, `bearer`, and `oauth2` (with 60s pre-expiry auto-refresh and AES-GCM D1 token persistence).
  - Added `discoverRemoteMcpForRecord` and `executeRemoteToolForRecord` in `src/proxy/client.ts` to unify multi-auth connection/execution and scrub OAuth secrets from thrown errors.
- **After `CP-Phase-04` (`COMPLETED`):**
  - Extended `connect_mcp` in `src/server.ts` with `group`, `description`, and `authType` (preserving existing Bearer & OAuth 2.0 credentials on reconnect).
  - Registered new `edit_mcp` meta-tool in `src/server.ts` (`newAlias`, `group`, `description`, `url` with SSRF check, `transport`, `authHeader`, `clearAuth`, `refreshTools`).
  - Extended `list_mcps` with `group` filter and `Group` / `Auth Mode` output, and wired `call_tool` through `resolveServerAuthHeader` so OAuth 2.0 servers execute transparently with secret redaction.
  - Updated `src/storage/d1.ts` 5-arg `upsertMcpServer` SQL and `listMcpServers` `authType` derivation.
- **After `CP-Phase-05` (`COMPLETED`):**
  - Created `src/admin/routes.ts` implementing authenticated `/api/admin/overview`, `/api/admin/servers` (list/create/patch/delete/test + group & authType & search filters), `/api/admin/servers/:alias/oauth/start`, `/api/admin/logs`, `/api/admin/r2`, and `/api/oauth/callback` (admin-session + one-time PKCE `state` + code exchange + tool sync).
  - Mounted `createAdminApiRoutes()` in `src/index.ts` before `/:secret/*` and `app.notFound`.
- **After `CP-Phase-06` (`COMPLETED`):**
  - Created `src/admin/ui.ts` (`ADMIN_PANEL_CSP`, `renderAdminPanelHtml()`) delivering the self-contained Control Panel UI (First-run Setup, Login, Unconfigured screen, Group sidebar & mobile tabs, Master Gateway URL `/mcp` + `/sse` toggle with Show/Hide & Copy, live search + auth mode filters, fixed-column server list, Add/Edit modal for No-Auth / Bearer / OAuth 2.0, in-DOM Delete modal, and Tools / Execution Logs / chunked R2 Output inspector drawer).
  - Mounted `GET /admin` (with `Content-Security-Policy`) and `GET /` browser redirect (`Accept: text/html` -> `302 /admin`; API clients -> `404`) in `src/index.ts`.
- **After `CP-Phase-07` (`COMPLETED`):**
  - Added optional atomic JSON snapshot persistence (`MCP_NEXUS_DATA_FILE`) in `server.ts`, ignored `.data/` in `.gitignore`, and documented `MCP_NEXUS_DATA_FILE` in `.env.example`.
  - Expanded test coverage to `8` test files (`61 / 61` passing): added `tests/oauth.test.ts` (5 tests) and `tests/admin.test.ts` (3 tests), plus expanded `tests/server.test.ts` (5 tests) and `tests/index.test.ts` (6 tests).
  - Synchronized `README.md`, `project/`, `docs/` (including `docs/guides/control-panel-and-oauth.md`), and froze `BASELINE-03` (`notes/BASELINE/03_CONTROL_PANEL_BASELINE_FREEZE.md`).

---

## 3. Not Yet Implemented / Pending Features

*(All 7 phases of the Control Panel & Multi-Auth initiative are now COMPLETED.)*

1. **Group-Wise MCP Separation (`CP-Phase-01`, `CP-Phase-04`, `CP-Phase-06` — COMPLETED):** `group_name` and `description` columns, `listGroups()`, group filtering in `list_mcps`, Control Panel sidebar, and mobile tabs are all live.
2. **Admin Login & Session Protection (`CP-Phase-02` — COMPLETED):** `ADMIN_USERNAME`/`ADMIN_PASSWORD` + first-run setup, HMAC-SHA256 `HttpOnly` signed session cookie, brute-force rate limit, CSRF `Origin` validation are live.
3. **OAuth 2.0 Multi-Auth HTTP Callback (`CP-Phase-05` — COMPLETED):** Core PKCE/Client Credentials/Auto-Refresh engine (`CP-Phase-03`), AI Agent `call_tool` wiring (`CP-Phase-04`), and `/oauth/start` + `/api/oauth/callback` (`CP-Phase-05`) are live.
4. **AI Agent `edit_mcp` & Full Parity (`CP-Phase-04` — COMPLETED):** All 6 meta-tools (`connect_mcp`, `edit_mcp`, `list_mcps`, `call_tool`, `disconnect_mcp`, `read_r2_output`) are live and synced with D1 group/auth metadata.
5. **Admin REST Control API (`CP-Phase-05` — COMPLETED):** `/api/admin/*` endpoints for CRUD, live connection test, tool schema view, execution log reading, and R2 inspection are mounted and session-protected.
6. **Web Control Panel UI (`CP-Phase-06` — COMPLETED):** Compact, responsive `/admin` web UI with login/setup, group sidebar, add/edit modal for all 3 auth types, and tools/logs/R2 drawer is live and Playwright-verified across desktop & mobile.
7. **Durable Storage & Automated Tests/Docs (`CP-Phase-07` — COMPLETED):** Optional local atomic JSON persistence (`MCP_NEXUS_DATA_FILE`) in `server.ts`, `61 / 61` Vitest regression tests across `8` test files, fully synchronized `README.md` / `project/` / `docs/`, and frozen `BASELINE-03`.
