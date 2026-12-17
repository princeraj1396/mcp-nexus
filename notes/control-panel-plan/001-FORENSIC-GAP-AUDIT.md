# 001 — Forensic Gap Audit & Scope-Lock Plan (`mcp-nexus` Control Panel + Multi-Auth)

- **Audit Date:** `2026-12-17`
- **Audited Baseline:** `BASELINE-02` (`notes/BASELINE/02_NODE_CONTROL_PANEL_PRE_UPDATE_BASELINE.md`)
- **Target Mission:**
  1. Compact, professional, personal **Web Control Panel** with Admin Login.
  2. **Group-Wise MCP Organization** (`group_name` separation, tabs/filters, group editing).
  3. **Full Auth Support:** `none` (No Auth), `bearer` (Bearer Token / API Key / Custom Header), and `oauth2` (OAuth 2.0 Client Credentials + Authorization Code PKCE + Auto Token Refresh).
  4. **Bi-Directional Sync & Full AI Agent Parity:** Anything added/edited/removed in the Web Panel is immediately usable by the AI Agent via `mcp-nexus`, and anything added/edited/removed by the AI Agent in chat immediately appears in the Web Panel.
  5. **Production Persistence Option:** Eliminate data loss on container/server restart when deployed persistently.

> Every finding below cites exact file paths, line numbers, and verbatim code block proofs measured directly from `BASELINE-02`, followed by an exact code patch reference and strict **Scope Lock**.

---

## Executive Summary of Forensic Gaps

| ID | Priority | Category | Affected File(s) | Target Phase |
| --- | --- | --- | --- | --- |
| `CP-F01` | **CRITICAL** | Missing Group Schema & Auth Mode Columns | `schema.sql`, `src/types.ts`, `src/storage/d1.ts`, `server.ts` | `CP-Phase-01` |
| `CP-F02` | **CRITICAL** | No Admin Authentication / Session Management | `src/types.ts`, `src/utils/crypto.ts`, `src/index.ts`, `.env.example`, `server.ts` | `CP-Phase-02` |
| `CP-F03` | **CRITICAL** | Single-Header Auth Only (No OAuth 2.0 Flow, PKCE, or Refresh) | `src/proxy/transport.ts`, `src/proxy/client.ts`, `src/storage/d1.ts` | `CP-Phase-03` |
| `CP-F04` | **HIGH** | AI Agent Lacks `edit_mcp` & Group Filtering Parity | `src/server.ts`, `src/storage/d1.ts` | `CP-Phase-04` |
| `CP-F05` | **HIGH** | No Admin REST API for Panel CRUD, Test, Refresh & Logs | `src/index.ts`, `src/storage/d1.ts`, `src/storage/r2.ts` | `CP-Phase-05` |
| `CP-F06` | **HIGH** | No Web Control Panel UI (Currently Stealth 404 on `/`) | `src/index.ts`, `src/admin/*` | `CP-Phase-06` |
| `CP-F07` | **HIGH** | Execution Logs Cannot Be Queried / Read Back | `src/storage/d1.ts`, `server.ts` | `CP-Phase-01` / `CP-Phase-05` |
| `CP-F08` | **MEDIUM** | Ephemeral In-Memory Storage in `server.ts` Loses Data on Restart | `server.ts` | `CP-Phase-07` |
| `CP-F09` | **MEDIUM** | Missing Control Panel, OAuth & Admin Auth Regression Tests & Docs | `tests/**`, `docs/**`, `project/**` | `CP-Phase-07` |

---

## Detailed Forensic Findings & Code Patch References

### CP-F01 [CRITICAL] — Database Schema & Domain Types Lack `group_name`, `auth_type`, and OAuth 2.0 Metadata
- **Files & Lines:**
  - `schema.sql:3-13`
  - `src/types.ts:20-42`
  - `src/storage/d1.ts:42-132`
  - `server.ts:28-51`, `96-119`
- **Code Block Proof (`schema.sql:3-13`):**
```sql
CREATE TABLE IF NOT EXISTS mcp_servers (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  alias TEXT UNIQUE NOT NULL,
  url TEXT NOT NULL,
  transport_type TEXT NOT NULL DEFAULT 'auto',
  encrypted_auth TEXT,
  tools_cache TEXT NOT NULL DEFAULT '[]',
  status TEXT NOT NULL DEFAULT 'active',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
```
- **Code Block Proof (`src/types.ts:20-42`):**
```ts
export interface McpServerRecord {
  id: number;
  alias: string;
  url: string;
  transport_type: TransportType;
  encrypted_auth: string | null;
  tools_cache: string;
  status: string;
  created_at: string;
  updated_at: string;
}
```
- **Root Cause & Impact:** `mcp_servers` has no `group_name` column (preventing group-wise separation in both the panel and `list_mcps`), no `auth_type` discriminator (`"none" | "bearer" | "oauth2"`), no `description` field for human/agent notes, and no encrypted OAuth 2.0 configuration/token columns (`encrypted_oauth_config`, `encrypted_oauth_tokens`, `oauth_expires_at`). Additionally, `server.ts` in-memory D1 mock hardcodes only those 9 columns (`server.ts:39-49`).
- **Exact Code Patch Reference:**
  1. Extend `schema.sql` with `group_name TEXT NOT NULL DEFAULT 'General'`, `description TEXT NOT NULL DEFAULT ''`, `auth_type TEXT NOT NULL DEFAULT 'none'`, `encrypted_oauth_config TEXT`, `encrypted_oauth_tokens TEXT`, `oauth_expires_at TEXT`, plus `idx_mcp_servers_group` index and an `oauth_states` table for PKCE state persistence.
  2. Update `src/types.ts` with `AuthType = "none" | "bearer" | "oauth2"`, `OAuth2Config`, `OAuth2TokenBundle`, and extended `McpServerRecord` / `McpServerPublicInfo` (including `group_name`, `description`, `auth_type`, `has_auth`, `oauth_status`).
  3. Update `src/storage/d1.ts` (`upsertMcpServer`, `listMcpServers`, `updateMcpServerGroupOrMeta`, `updateOAuthTokens`) and mirror the new columns/queries inside `server.ts`'s `createInMemoryD1()`.
- **Phase & Scope Lock:** `CP-Phase-01` — Allowed: `schema.sql`, `src/types.ts`, `src/storage/d1.ts`, `server.ts` (`createInMemoryD1` only). Untouched: `src/index.ts`, `src/server.ts`, `src/proxy/*`, `src/storage/r2.ts`, `src/utils/crypto.ts`.

---

### CP-F02 [CRITICAL] — No Admin Login, Credential Config, or Session Signing Mechanism
- **Files & Lines:**
  - `src/types.ts:5-10`
  - `src/utils/crypto.ts:106-117`
  - `src/index.ts:46-70`
  - `.env.example:1-3`
  - `server.ts:180-210`
- **Code Block Proof (`src/types.ts:5-10`):**
```ts
export interface Env {
  DB: D1Database;
  STORAGE: R2Bucket;
  SECRET_SLUG: string;
  ENCRYPTION_KEY: string;
}
```
- **Code Block Proof (`src/index.ts:47-56`):**
```ts
app.use("/:secret/*", async (c, next) => {
  const configuredSecret = c.env.SECRET_SLUG;
  if (!configuredSecret || configuredSecret.trim().length === 0) {
    return c.json({ error: "Server misconfigured" }, 500);
  }

  const providedSecret = c.req.param("secret") ?? "";
  if (!constantTimeEqual(providedSecret, configuredSecret)) {
    return c.json({ error: "Not found" }, 404);
  }
```
- **Root Cause & Impact:** Currently only `SECRET_SLUG` protects `/:secret/*` for MCP protocol clients. There is no `ADMIN_USERNAME` / `ADMIN_PASSWORD` binding, no HMAC-SHA256 stateless signed cookie helper (required for Cloudflare Workers / stateless Hono execution), and no CSRF/origin verification for browser-based admin mutations.
- **Exact Code Patch Reference:**
  1. Add optional `ADMIN_USERNAME?: string` and `ADMIN_PASSWORD?: string` (or `ADMIN_PASSKEY`) to `Env` in `src/types.ts`, `.env.example`, and `buildNodeEnv()` in `server.ts`.
  2. Add Web Crypto HMAC-SHA256 `signSessionToken` and `verifySessionToken` helpers in `src/utils/crypto.ts` using `ENCRYPTION_KEY` (with expiration timestamp and `constantTimeEqual` signature verification — zero Node built-ins).
  3. Create `src/admin/auth.ts` implementing `adminLogin`, `adminLogout`, `requireAdminSession` middleware (`HttpOnly`, `SameSite=Lax`, `Path=/`), and constant-time login verification + simple in-isolate sliding-window rate limiter against brute force.
- **Phase & Scope Lock:** `CP-Phase-02` — Allowed: `src/types.ts`, `src/utils/crypto.ts`, `src/admin/auth.ts` (new), `src/index.ts` (mount `/api/admin/login`, `/api/admin/logout`, `/api/admin/session` only), `.env.example`, `server.ts` (`buildNodeEnv` only). Untouched: `src/server.ts`, `src/proxy/*`, `src/storage/*`.

---

### CP-F03 [CRITICAL] — Proxy Transport Only Supports Static `Authorization` Header (No OAuth 2.0)
- **Files & Lines:**
  - `src/proxy/transport.ts:158-186`, `314-362`
  - `src/proxy/client.ts:80-152`
- **Code Block Proof (`src/proxy/transport.ts:180-186`):**
```ts
    if (authHeader && currentUrl.origin === initialOrigin) {
      if (!headers.has("Authorization")) {
        headers.set("Authorization", authHeader);
      }
    } else if (currentUrl.origin !== initialOrigin) {
      headers.delete("Authorization");
    }
```
- **Code Block Proof (`src/proxy/transport.ts:321-326`):**
```ts
  const effectiveAuth =
    trimmedAuth && trimmedAuth.length > 0 ? trimmedAuth : undefined;

  const requestInit: RequestInit | undefined = effectiveAuth
    ? { headers: { Authorization: effectiveAuth } }
    : undefined;
```
- **Root Cause & Impact:** Remote MCP servers requiring **OAuth 2.0** (Client Credentials grant or Authorization Code + PKCE with Refresh Tokens) cannot authenticate, refresh expired access tokens, or complete browser consent callbacks.
- **Exact Code Patch Reference:**
  1. Create `src/proxy/oauth.ts` supporting:
     - `fetchClientCredentialsToken(...)`: SSRF-validated via `validateRemoteMcpUrl` (`http:`/`https:`, no private IPs).
     - `buildOAuthAuthorizationUrl(...)`: generates cryptographically random `state` + PKCE `code_verifier` / `S256` `code_challenge`, persists encrypted PKCE state in `oauth_states` (`D1`).
     - `exchangeOAuthCodeForTokens(...)` and `refreshOAuthAccessToken(...)`: SSRF-validated token endpoint POST, returns encrypted `OAuth2TokenBundle` + `expiresAt`.
     - `resolveEffectiveAuthHeader(db, record, encryptionKey)`: for `none` -> `undefined`; for `bearer` -> decrypt `encrypted_auth`; for `oauth2` -> decrypt `encrypted_oauth_tokens`, auto-refresh if expired or within 60s of expiry (or fetch via `client_credentials`), persist refreshed encrypted tokens back to D1, and return `Bearer <access_token>`.
  2. Update `src/proxy/client.ts` and `src/proxy/transport.ts` to accept resolved `Authorization` cleanly without breaking existing `discoverRemoteMcp(url, authHeader, preferredTransport)` signature.
- **Phase & Scope Lock:** `CP-Phase-03` — Allowed: `src/proxy/oauth.ts` (new), `src/proxy/transport.ts`, `src/proxy/client.ts`, `src/storage/d1.ts` (OAuth state & token update helpers only), `src/types.ts`. Untouched: `src/server.ts`, `src/index.ts`, `src/admin/*`, `src/storage/r2.ts`.

---

### CP-F04 [HIGH] — AI Agent Lacks `edit_mcp` Meta-Tool, Group Assignment, and Group Filtering
- **Files & Lines:**
  - `src/server.ts:79-304`
- **Code Block Proof (`src/server.ts:80-114`):**
```ts
  // 1) connect_mcp
  server.registerTool(
    "connect_mcp",
    {
      ...
      inputSchema: {
        alias: ...,
        url: ...,
        authHeader: ...,
        transport: ...,
        clearAuth: ...,
      },
    },
```
- **Code Block Proof (`src/server.ts:204-222`):**
```ts
  // 2) list_mcps
  server.registerTool(
    "list_mcps",
    {
      ...
      inputSchema: {
        alias: ...,
        includeSchemas: ...,
      },
    },
```
- **Root Cause & Impact:**
  1. `connect_mcp` cannot assign `group` or `description`, nor configure `authType` (`none` | `bearer` | `oauth2`).
  2. There is no `edit_mcp` tool to rename/move an MCP's `group`, update `url`, `description`, or `transport` without manually re-specifying everything, nor a `call_tool` path that uses `resolveEffectiveAuthHeader` for OAuth 2.0 servers added from the Web Panel!
  3. `list_mcps` cannot filter by `group` (e.g., `list_mcps({ group: "DevTools" })`).
- **Exact Code Patch Reference:**
  1. Extend `connect_mcp` in `src/server.ts` with optional `group` (default `"General"`), `description` (optional), and `authType` (`"none" | "bearer" | "oauth2"`, auto-inferred as `"bearer"` if `authHeader` is provided so existing callers remain 100% compatible).
  2. Add `edit_mcp(alias, newAlias?, group?, description?, url?, transport?, authHeader?, clearAuth?)` meta-tool to `src/server.ts` (bringing meta-tools to 6 compact tools).
  3. Extend `list_mcps` with optional `group?: string` filter and display `Group: <group_name>` and `Auth Mode: <auth_type>` in formatted output.
  4. Update `call_tool` to resolve credentials via `resolveEffectiveAuthHeader(...)` so OAuth 2.0 MCPs configured via the Web Panel work seamlessly when the AI agent calls them.
- **Phase & Scope Lock:** `CP-Phase-04` — Allowed: `src/server.ts`, `src/storage/d1.ts` (metadata update / group filter query helpers). Untouched: `src/index.ts`, `src/admin/*`, `src/proxy/oauth.ts`, `src/storage/r2.ts`.

---

### CP-F05 [HIGH] — No Admin HTTP REST API for Managing Servers, Groups, OAuth Flows, or Logs
- **Files & Lines:**
  - `src/index.ts:41-122`
- **Code Block Proof (`src/index.ts:115-122`):**
```ts
// Mount stateless Master MCP Server on both Streamable HTTP and SSE paths
app.all("/:secret/mcp", handleMcpRequest);
app.all("/:secret/sse", handleMcpRequest);

// Hide all unknown routes with 404
app.notFound((c) => {
  return c.json({ error: "Not found" }, 404);
});
```
- **Root Cause & Impact:** There are no authenticated HTTP endpoints for the Web Panel to list servers/groups, create/edit/delete servers, trigger live connection tests & tool refreshes, initiate/complete OAuth 2.0 authorization redirects, read recent execution logs, inspect R2 offloaded outputs, or retrieve the masked/copyable Master MCP endpoint URL.
- **Exact Code Patch Reference:**
  - Create `src/admin/routes.ts` and mount under `/api/admin/*` (protected by `requireAdminSession`) + `/api/oauth/callback` (protected by PKCE `state` verification + admin session):
    - `GET /api/admin/overview` (summary counts, group list, sanitized gateway info)
    - `GET /api/admin/servers` (supports `?group=` & `?q=`)
    - `POST /api/admin/servers` (add + probe & cache tools)
    - `PATCH /api/admin/servers/:alias` (edit alias/group/url/transport/auth/description + optional re-probe)
    - `POST /api/admin/servers/:alias/test` (live re-connect & refresh `tools_cache`)
    - `DELETE /api/admin/servers/:alias`
    - `POST /api/admin/servers/:alias/oauth/start` (returns OAuth authorize URL for popup/redirect)
    - `GET /api/oauth/callback` (handles OAuth 2.0 code exchange, encrypts & saves tokens, renders safe self-closing HTML confirmation)
    - `GET /api/admin/logs` (paginated `execution_logs`, secret-free)
    - `GET /api/admin/r2` (inspect offloaded R2 output chunks via `readR2Output`)
- **Phase & Scope Lock:** `CP-Phase-05` — Allowed: `src/admin/routes.ts` (new), `src/index.ts` (mount admin routes), `src/storage/d1.ts` (add `listExecutionLogs` / `listGroups`), `server.ts` (add `execution_logs` `SELECT` support in `createInMemoryD1`). Untouched: `src/server.ts`, `src/proxy/*`, `src/storage/r2.ts`.

---

### CP-F06 [HIGH] — No Web Control Panel UI (Root `/` Currently Returns Stealth 404)
- **Files & Lines:**
  - `src/index.ts:119-122`
- **Code Block Proof (`src/index.ts:119-122`):**
```ts
// Hide all unknown routes with 404
app.notFound((c) => {
  return c.json({ error: "Not found" }, 404);
});
```
- **Root Cause & Impact:** Opening the app URL in a browser currently returns `404 {"error":"Not found"}`. There is no Admin Login view or Control Panel UI for managing MCP servers, groups, or auth credentials.
- **Exact Code Patch Reference:**
  - Create `src/admin/ui.ts` serving a self-contained, zero-build, CSP-safe single-page HTML/CSS/JS Control Panel at `GET /admin` (and `GET /` redirecting cleanly to `/admin` when browser `Accept: text/html`, or configurable via `ENABLE_PANEL` while keeping `/:secret/mcp`, `/:secret/sse`, and unknown API paths protected).
  - Features in UI:
    1. **Admin Login Gate** (compact centered card, error feedback, sign-out).
    2. **Top Header Bar:** Brand, Master MCP URL copy button (`/mcp` & `/sse` tabs), Quick Search, "+ Add MCP Server" primary action.
    3. **Group Sidebar / Filter Pills:** `All Servers`, per-group counts (`General`, `DevTools`, etc.), instant group filtering.
    4. **Compact Server Cards / Table:** Alias, Group badge, Auth badge (`No Auth` / `Bearer` / `OAuth 2.0` + token status), Transport badge, Tool count, Updated timestamp, Actions (`Test / Sync`, `Edit`, `Tools`, `Authorize OAuth`, `Delete`).
    5. **Add / Edit MCP Modal:** Group selector/custom input, Alias, URL, Transport (`auto` / `streamable-http` / `sse`), Auth Type switcher (`None` / `Bearer Token` / `OAuth 2.0` Client Credentials or Authorization Code PKCE), `clearAuth` toggle.
    6. **Tools & Execution Logs Drawer:** Inspect cached tool `inputSchema`s, run quick test/inspect, view recent `execution_logs` & R2 offloaded outputs.
- **Phase & Scope Lock:** `CP-Phase-06` — Allowed: `src/admin/ui.ts` (new), `src/index.ts` (mount `GET /admin` and `GET /` -> `/admin`, update CSP/headers for HTML route). Untouched: `src/server.ts`, `src/proxy/*`, `src/storage/*`, `src/utils/crypto.ts`.

---

### CP-F07 [HIGH] — `execution_logs` Is Write-Only (`src/storage/d1.ts` Has No Read Query)
- **Files & Lines:**
  - `src/storage/d1.ts:146-175`
  - `server.ts:59-78`, `95-121`
- **Code Block Proof (`src/storage/d1.ts:146-175`):**
```ts
export async function logToolExecution(
  db: D1Database,
  log: ExecutionLogInput,
): Promise<void> {
  try {
    await db
      .prepare(
        `INSERT INTO execution_logs (...) VALUES (?, ?, ?, ?, ?, ?)`,
      )
      ...
```
- **Root Cause & Impact:** `d1.ts` only writes to `execution_logs`; there is no `listExecutionLogs(db, options)` query, and `server.ts`'s `createInMemoryD1().all()` ignores `FROM execution_logs` (`server.ts:120` returns `[]`).
- **Exact Code Patch Reference:**
  - Add `listExecutionLogs(db, { alias?, limit? })` in `src/storage/d1.ts` (and `server.ts` in-memory `D1` handler for `FROM execution_logs ORDER BY id DESC LIMIT ?`).
- **Phase & Scope Lock:** Implemented across `CP-Phase-01` (D1 query) and `CP-Phase-05` (Admin `/api/admin/logs` route).

---

### CP-F08 [MEDIUM] — In-Memory D1/R2 Stubs in `server.ts` Lose State on Container Sleep/Restart
- **Files & Lines:**
  - `server.ts:11-178`
- **Code Block Proof (`server.ts:11-15`):**
```ts
// MOCKED — in-memory Cloudflare D1 stub; data is lost on container sleep/restart
function createInMemoryD1(): D1Database {
  const servers = new Map<string, McpServerRecord>();
  const logs: Array<Record<string, unknown>> = [];
```
- **Root Cause & Impact:** In AI Studio's Node.js runtime, `server.ts` stores `mcp_servers`, `execution_logs`, and R2 objects in RAM (`Map`). Restarting the server wipes all connected MCP servers.
- **Exact Code Patch Reference:**
  - Add optional local file-backed JSON/SQLite-compatible persistence OR pluggable Cloud SQL / PostgreSQL adapter hook in `server.ts` (outside `src/` so `src/` stays 100% Web-Standard Cloudflare-compatible!) when running in Node.js mode, and document persistent Cloud SQL / Cloudflare D1+R2 deployment in `CP-Phase-07`.
- **Phase & Scope Lock:** `CP-Phase-07` — Allowed: `server.ts` (optional `.data/` JSON snapshot fallback for local dev durability if `PERSIST_LOCAL_DEV=true`, plus Cloud SQL readiness docs), `tests/**`, `docs/**`, `project/**`.

---

### CP-F09 [MEDIUM] — Missing Automated Tests & Documentation for Control Panel, Groups, OAuth 2.0, and `edit_mcp`
- **Files & Lines:**
  - `tests/` (currently 6 files / 50 tests covering `BASELINE-02` only)
  - `docs/` & `project/` (currently describe headless Zero-UI v1.0.0 only)
- **Exact Code Patch Reference:**
  - Add `tests/admin.test.ts` (login, signed session, rate limit, unauthorized 401, group CRUD, `edit_mcp`, `/api/admin/servers`, logs), `tests/oauth.test.ts` (client credentials, PKCE URL + state + callback exchange, auto token refresh, SSRF block on token/auth URLs), and update `tests/server.test.ts` & `tests/index.test.ts`.
  - Update `project/*` and `docs/*` in `CP-Phase-07` to match every new endpoint, env var, and UI workflow strictly.
- **Phase & Scope Lock:** `CP-Phase-07`.
