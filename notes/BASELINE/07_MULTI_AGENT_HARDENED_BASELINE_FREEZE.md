# BASELINE-07 — Multi-Agent Hardened Canonical Active Baseline Freeze (`mcp-nexus`)

- **Baseline ID:** `BASELINE-07`
- **Freeze Timestamp:** `2026-12-17`
- **Status:** **ACTIVE CANONICAL BASELINE (Supersedes `BASELINE-06`)**
- **Previous Checkpoints Included:** `BASELINE-00` through `BASELINE-06` + Complete Multi-Agent Hardening Initiative (`MAH-Phase-01` .. `MAH-Phase-04`)

---

## 1. Exact Verified Runtime & Repository Snapshot At Freeze

1. **Stateless Master MCP Protocol Gateway (`src/index.ts`, `src/server.ts`, `functions/[[path]].ts`):**
   - Protocol endpoints `/:secret/mcp` and `/:secret/sse` validated via constant-time `constantTimeEqual(secret, SECRET_SLUG)`.
   - Supports concurrent multi-agent executions using stateless `WebStandardStreamableHTTPServerTransport`.
   - Extracts opt-in per-agent execution context (`extractMcpAgentContext`) from query parameters (`?agent=`, `?readonly=true`, `?groups=Work,DevTools`) or headers (`x-mcp-agent`, `x-mcp-readonly`, `x-mcp-groups`), passing `McpAgentContext` into `createMasterMcpServer(env, context)`.
   - Connections omitting these parameters retain 100% unrestricted administrator tool parity.
   - Enforces `1 MiB` (`1,048,576` bytes) payload body cap and applies security headers (`X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`, `Cache-Control: no-store` except SSE).
   - Serves `/health`, `/admin` (CSP-locked Control Panel), `/admin/` & `/admin/*` (`302 -> /admin`), and browser root `/` (`302 -> /admin` for HTML, stealth `404` for API clients).
   - Any browser navigation to unconfigured URLs redirects `302 -> /admin` when initial admin setup or Cloudflare bindings are pending.

2. **Master MCP 6 Meta-Tools & Multi-Agent Isolation (`src/server.ts`):**
   - **`connect_mcp`:** Registers/updates server, auto-detects Streamable HTTP / SSE, encrypts auth/OAuth config with AES-256-GCM, and caches tools in D1. Rejects with `{ isError: true }` when `readOnly === true`.
   - **`edit_mcp`:** Edits alias, group, description, URL, transport, or credentials. Rejects with `{ isError: true }` when `readOnly === true`.
   - **`list_mcps`:** Lists servers, groups, auth modes, and tool schemas. Automatically filters visible servers to `allowedGroups` when scoped.
   - **`call_tool`:** Enforces `allowedGroups` scope; resolves auth (with single-flight refresh deduplication and 1-time `401 Unauthorized` forced refresh retry); logs telemetry with `agent_name` in `execution_logs`; offloads `> 15,000` chars to R2 with `customMetadata`; and scrubs secrets via `redactSensitiveText`.
   - **`disconnect_mcp`:** Removes server and credentials from D1. Rejects with `{ isError: true }` when `readOnly === true`.
   - **`read_r2_output`:** Safely paginates R2 offloaded tool outputs up to `10 MiB`.

3. **Multi-Auth OAuth 2.0 Engine & Resilient Transport (`src/proxy/*`):**
   - Supports `none`, `bearer` (AES-256-GCM), and `oauth2` (`authorization_code` with PKCE `S256` and `client_credentials`).
   - Deduplicates concurrent OAuth 2.0 token refreshes per alias and token snapshot via in-memory `inFlightOAuthRefreshes: Map<string, Promise<ResolvedServerAuth>>`.
   - Detects cross-isolate token rotation races on `invalid_grant` and recovers via `tryReadRotatedBundleFromD1`.
   - Automatically executes a 1-time `forceRefresh: true` retry on `401 Unauthorized` across both `executeRemoteToolForRecord` and MCP `call_tool`.
   - Dual transport (`streamable-http` -> `sse`) auto-detection in `connectWithDualTransport`; skips SSE fallback on `401` or `429` to avoid redundant requests.
   - Classifies upstream `429 Too Many Requests` (parsing safe `Retry-After` seconds/date) and transient `502`/`503`/`504` errors cleanly, cancelling unread response bodies.
   - Idempotent tool discovery (`discoverRemoteMcp`, `tools/list`) retries transient `5xx` / network drops once (`~250ms` delay); mutating `executeRemoteTool` (`tools/call`) never auto-retries `5xx` to prevent duplicate writes.
   - Comprehensive SSRF protection (`validateRemoteMcpUrl`): blocks localhost, `.local`, private/CGNAT/link-local IPv4/IPv6, and caps redirects at 3 hops with `Authorization` stripping on cross-origin transitions.
   - Bounded execution timeouts: `12s` connect/handshake, `15s` tools/list, `25s` tools/call.

4. **D1 Database Schema & Zero-Downtime Migration (`schema.sql`, `src/storage/d1.ts`, `scripts/cf-auto-setup.mjs`):**
   - 4 tables (`mcp_servers`, `execution_logs`, `oauth_states`, `admin_config`) and 4 core indexes in `schema.sql` (exactly 8 DDL statements).
   - `execution_logs` contains additive column `agent_name TEXT NOT NULL DEFAULT ''`.
   - `scripts/cf-auto-setup.mjs` verifies existing column definitions via `PRAGMA table_info(execution_logs)` and automatically runs `ALTER TABLE execution_logs ADD COLUMN agent_name TEXT NOT NULL DEFAULT '';` and `CREATE INDEX IF NOT EXISTS idx_execution_logs_agent_name ON execution_logs (agent_name);`.
   - `src/storage/d1.ts` catches `no such column: agent_name` errors defensively on both `INSERT` and `SELECT`, seamlessly falling back to legacy 6-column and 8-column SQL queries without disruption.
   - `listExecutionLogs` supports optional `{ alias, agent, limit }` filtering.

5. **Admin Control Panel & REST API (`src/admin/*`):**
   - Session authentication via HMAC-SHA256 signed `HttpOnly` cookies (`mcp_nexus_admin`).
   - Durable admin account storage in D1 `admin_config` with PBKDF2-SHA256 password hashing; rate limiter blocks >10 failed attempts within 5 minutes per IP (`429`).
   - Self-contained, CSP-locked Web UI (`/admin`) with real-time status, groups sidebar, search, 3-mode server modal, tools viewer, execution logs drawer with `[agent: <name>]` badge, and paginated R2 chunk inspector.
   - REST API endpoints: `/api/admin/overview`, `/api/admin/servers`, `/api/admin/servers/:alias`, `/api/admin/servers/:alias/test`, `/api/admin/servers/:alias/oauth/start`, `/api/admin/logs` (with `?agent=` filter), and `/api/admin/r2`.
   - PKCE OAuth callback handler: `GET /api/oauth/callback`.

6. **Cloudflare Deployment & Node.js Server (`server.ts`, `functions/[[path]].ts`, `scripts/cf-*.mjs`):**
   - `functions/[[path]].ts` exports `onRequest` routing directly to `app.fetch(context.request, context.env, context)` on Cloudflare Pages.
   - `scripts/cf-auto-setup.mjs` idempotently configures Cloudflare D1, R2, schema migrations, bindings, and environment variables.
   - `scripts/cf-build-pages.mjs` compiles Pages assets generating `dist/_routes.json` without conflicting `dist/index.html`.
   - `server.ts` provides local Node.js development and production serving on port 3000, with optional atomic JSON snapshot persistence (`MCP_NEXUS_DATA_FILE`) preserving servers, logs (with `agent_name`), and `adminConfig` across restarts.

---

## 2. Verification Proofs At Freeze

- **TypeScript Compilation (`compile_applet` / `tsc --noEmit`):** PASS (`0` errors)
- **Linting (`npm run lint` / `tsc --noEmit`):** PASS (`0` errors)
- **Cloudflare Pages Output Build (`npm run build:pages`):** PASS
- **Cloudflare Pages Wrangler Functions Compilation (`npx wrangler pages functions build functions`):** PASS (`wrangler@4.175.0`, `0` errors)
- **Zero Node Built-in Imports in `src/` or `functions/`:** PASS (`ZERO_NODE_BUILTINS_OK`)
- **Automated Test Suite (`npm test` / `vitest run`):** PASS (**`9 / 9` suites, `78 / 78` tests passing**):
  - `tests/crypto.test.ts` (5 tests)
  - `tests/d1.test.ts` (6 tests)
  - `tests/r2.test.ts` (4 tests)
  - `tests/transport.test.ts` (30 tests)
  - `tests/index.test.ts` (7 tests)
  - `tests/server.test.ts` (6 tests)
  - `tests/oauth.test.ts` (6 tests)
  - `tests/admin.test.ts` (3 tests)
  - `tests/cf-pages.test.ts` (11 tests)
- **Manifest Consistency:** Every directory under `notes/`, `project/`, and `docs/` contains a synchronized `README.md` and `MANIFEST.md`.
