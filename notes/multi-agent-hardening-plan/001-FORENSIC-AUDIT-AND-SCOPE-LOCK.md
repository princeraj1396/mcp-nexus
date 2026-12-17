# 001 — Forensic Audit & Exact Scope Locks (`BASELINE-06` -> Multi-Agent Hardening)

- **Audited Baseline:** `BASELINE-06` (`notes/BASELINE/06_MULTI_AGENT_PRE_UPGRADE_BASELINE_FREEZE.md`)
- **Audit Date:** `2026-12-17`
- **Verified Suite At Audit:** `9 / 9` Vitest suites (`71 / 71` tests), `tsc --noEmit` (`0` errors), `npm run build:pages` PASS, `wrangler pages functions build functions` PASS
- **Strict Ground-Truth Rule:** Every finding, file path, line number, and code snippet below comes directly from reading the live source files at `BASELINE-06`.

---

## Part 1 — Forensic Audit of Concurrent Multi-Agent Gaps (With Exact Code Proofs)

### Finding `MAH-01`: Concurrent OAuth 2.0 Token Refresh Collision & Missing `401` Early-Revocation Recovery
- **Severity:** High (when 2+ AI agents share an `oauth2` remote MCP server)
- **Exact Files & Line Proofs:**
  1. `src/proxy/oauth.ts:444-490`:
     ```ts
     if (
       currentBundle &&
       currentBundle.accessToken &&
       !isTokenExpiredOrExpiring(
         currentBundle.expiresAt ?? record.oauth_expires_at ?? null,
       )
     ) {
       const header = formatAuthorizationHeader(currentBundle);
       secretsToRedact.push(header);
       return { authHeader: header, secretsToRedact };
     }

     let refreshedBundle: OAuth2TokenBundle | null = null;
     if (currentBundle?.refreshToken) {
       try {
         refreshedBundle = await refreshAccessToken(
           parsedConfig,
           currentBundle.refreshToken,
         );
     ```
     - **Gap Proof:** There is **no** in-flight per-alias deduplication map (`inFlightRefreshes`), **no** D1 re-read recovery if a concurrent request already updated `encrypted_oauth_tokens`, and **no** `forceRefresh?: boolean` parameter when an access token is revoked before `expiresAt`. If two agents call an expiring OAuth 2.0 MCP server at the exact same millisecond on a rotating-refresh-token provider, both send the old `refreshToken`: request #1 rotates and persists the new bundle, while request #2 throws `invalid_grant`.
  2. `src/proxy/client.ts:157-216`:
     ```ts
     export async function executeRemoteToolForRecord(params: {
       db: D1Database;
       record: McpServerRecord;
       encryptionKey?: string;
       toolName: string;
       args?: Record<string, unknown>;
     }): Promise<{
       result: ProxyToolCallResult;
       secretsToRedact: string[];
     }> {
       const { authHeader, secretsToRedact } = await resolveServerAuthHeader({
         db: params.db,
         record: params.record,
         encryptionKey: params.encryptionKey,
       });
       ...
       const result = await executeRemoteTool({ ... });
     ```
     - **Gap Proof:** Neither `discoverRemoteMcpForRecord` (`lines 157-181`) nor `executeRemoteToolForRecord` (`lines 183-216`) checks for HTTP `401 Unauthorized` when `record.auth_type === "oauth2"`, nor retries once with a forced fresh token. Similarly, `src/server.ts:847-860` (`call_tool`) calls `resolveServerAuthHeader(...)` + `executeRemoteTool(...)` without a `401` refresh-and-retry path.

---

### Finding `MAH-02`: Opaque Upstream HTTP `429` / `502` / `503` / `504` Errors & Zero Read-Only Discovery Retry
- **Severity:** Medium (causes noisy multi-agent burst failures on temporary remote hiccups or rate limits)
- **Exact Files & Line Proofs:**
  1. `src/proxy/transport.ts:188-200`:
     ```ts
     for (let redirectCount = 0; redirectCount <= MAX_REDIRECTS; redirectCount++) {
       const response = await fetch(currentUrl.toString(), {
         ...init,
         method,
         body,
         headers,
         signal,
         redirect: "manual",
       });

       if (!REDIRECT_STATUSES.has(response.status)) {
         return response;
       }
     ```
     - **Gap Proof:** Non-redirect HTTP responses (`401`, `429` with `Retry-After`, `502`, `503`, `504`) pass straight through without structured status/Retry-After classification or bounded retry on transient read-only handshakes.
  2. `src/proxy/client.ts:83-155`:
     - **Gap Proof:** `discoverRemoteMcp` (`tools/list`, a safe idempotent read operation) makes a single connection attempt and fails immediately on a transient upstream `502`/`503`/`504`/socket blip. Meanwhile, `executeRemoteTool` (`tools/call`) must **never** blindly retry generic network timeouts or `5xx` (to avoid duplicate remote writes/charges), so `429`/`5xx` classification and read-only retry must be cleanly separated.

---

### Finding `MAH-03`: Shared Workspace Has No Opt-In Agent Context (`agent`, `readonly`, `groups`) & No `agent_name` Audit Column
- **Severity:** Medium-High (for teams/workflows running multiple distinct AI agents concurrently)
- **Exact Files & Line Proofs:**
  1. `src/index.ts:146-191`:
     ```ts
     async function handleMcpRequest(c: Context<{ Bindings: Env }>): Promise<Response> {
       const server = createMasterMcpServer(c.env);
     ```
     - **Gap Proof:** `handleMcpRequest` ignores optional caller query parameters/headers (`?agent=cursor` / `X-MCP-Agent`, `?readonly=true` / `X-MCP-Readonly`, `?groups=Work,DevTools` / `X-MCP-Groups`).
  2. `src/server.ts:116-120` & `src/server.ts:923-975`:
     - **Gap Proof:** `createMasterMcpServer(env: Env)` accepts no optional agent policy context, so any connected agent can call `connect_mcp`, `edit_mcp`, and `disconnect_mcp` (deleting shared servers for all other agents) and queries every group unrestrictedly.
  3. `schema.sql:21-30` & `src/storage/d1.ts:427-491` & `server.ts:338-365`:
     ```sql
     CREATE TABLE IF NOT EXISTS execution_logs (
       id INTEGER PRIMARY KEY AUTOINCREMENT,
       alias TEXT NOT NULL,
       tool_name TEXT NOT NULL,
       status TEXT NOT NULL,
       duration_ms INTEGER,
       r2_output_key TEXT,
       error_message TEXT,
       created_at TEXT NOT NULL DEFAULT (datetime('now'))
     );
     ```
     - **Gap Proof:** `execution_logs` has no `agent_name` column, `listExecutionLogs` cannot filter by agent, and `src/admin/ui.ts:1738-1763` cannot show which AI agent invoked a tool.
  4. **Critical Live-Migration Proof (`scripts/cf-auto-setup.mjs:12-37,260-280`):**
     - `cf-auto-setup.mjs` currently only runs `ALTER TABLE` upgrades for `REQUIRED_MCP_SERVER_COLUMNS` (`mcp_servers`), **not** `execution_logs`. Since live Cloudflare D1 `mcp-nexus-db` already exists, adding `agent_name` to `execution_logs` MUST add `REQUIRED_EXECUTION_LOG_COLUMNS` auto-migration in `scripts/cf-auto-setup.mjs` **AND** defensive column-missing fallback in `src/storage/d1.ts` so un-migrated D1 instances never crash with `no such column: agent_name`.

---

## Part 2 — Exact Scope Lock Matrix (Zero Feature Breakage Guarantee)

Every phase modifies **strictly** its locked file list and leaves all unrelated features untouched:

| Phase ID | Objective | Strictly Locked Files (`ONLY` These Files) | Strictly Untouched Files |
| --- | --- | --- | --- |
| **`MAH-Phase-01`** | OAuth 2.0 Single-Flight Refresh & `401` Auto-Retry | `src/proxy/oauth.ts`, `src/proxy/client.ts` | `src/index.ts`, `src/admin/*`, `src/server.ts`, `src/storage/*`, `src/utils/*`, `schema.sql`, `server.ts`, `scripts/*`, `functions/*` |
| **`MAH-Phase-02`** | Read-Only Discovery Retry & `429`/`5xx` Error Classification | `src/proxy/transport.ts`, `src/proxy/client.ts` | `src/index.ts`, `src/admin/*`, `src/server.ts`, `src/proxy/oauth.ts`, `src/storage/*`, `src/utils/*`, `schema.sql`, `server.ts`, `scripts/*` |
| **`MAH-Phase-03`** | Opt-In Per-Agent Context (`agent`, `readonly`, `groups`), `agent_name` D1 Migration & Logs UI Badge | `schema.sql`, `scripts/cf-auto-setup.mjs`, `server.ts`, `src/types.ts`, `src/storage/d1.ts`, `src/server.ts`, `src/index.ts`, `src/admin/routes.ts`, `src/admin/ui.ts` | `src/admin/auth.ts`, `src/proxy/*`, `src/storage/r2.ts`, `src/utils/*`, `functions/*`, `scripts/cf-build-pages.mjs`, `scripts/cf-deploy-pages.mjs`, `package.json`, `wrangler.toml` |
| **`MAH-Phase-04`** | Regression Tests, Complete Docs/Project Sync & `BASELINE-07` Freeze | `tests/**`, `docs/**`, `project/**`, `notes/**` | **All runtime code** (`src/**`, `functions/**`, `scripts/**`, `server.ts`, `schema.sql`, `package.json`, `wrangler.toml`) |

---

## বাংলা সারসংক্ষেপ (ফরেনসিক অডিট ও স্কোপ লক)
- **`BASELINE-06` যাচাইকৃত ভিত্তি:** `৭১/৭১` টেস্ট, `tsc --noEmit` ও `wrangler` Pages বিল্ড `০` এররসহ ফ্রিজ করা হয়েছে।
- **সোর্স কোড থেকে পাওয়া ৩টি মূল Multi-Agent দুর্বলতা:**
  1. **`MAH-01` (`src/proxy/oauth.ts`, `src/proxy/client.ts`):** একাধিক এজেন্ট ঠিক একই সময়ে মেয়াদ-শেষ OAuth 2.0 সার্ভারে কল করলে রোটেশন রিফ্রেশ টোকেন সংঘর্ষ (`invalid_grant`) হতে পারে; এবং মেয়াদের আগে টোকেন বাতিল হলে `401`-এ একবার auto-refresh + retry হয় না।
  2. **`MAH-02` (`src/proxy/transport.ts`, `src/proxy/client.ts`):** রিমোট `429 Rate Limit` (`Retry-After`) বা `502/503/504` স্পষ্টভাবে ক্লাসিফাই হয় না এবং নিরাপদ read-only `tools/list` ডিসকভারিতে ১ বার transient retry নেই।
  3. **`MAH-03` (`src/index.ts`, `src/server.ts`, `schema.sql`, `src/storage/d1.ts`, `scripts/cf-auto-setup.mjs`, `src/admin/ui.ts`):** সব এজেন্ট একসাথে চললে লগে কোন Agent (`?agent=cursor`) কল করেছে তা রেকর্ড থাকে না এবং কোনো এজেন্টকে Read-Only (`?readonly=true`) বা নির্দিষ্ট Group-এ (`?groups=Work`) সীমিত করার অপশন নেই। লাইভ `mcp-nexus-db` যেন `no such column` এররে না পড়ে সেজন্য অটো-মাইগ্রেশন ও নিরাপদ fallback রাখা হবে।
- প্রতি ফেজে **Strict Scope Lock** মানা হবে—আগের কোনো ফাংশন, UI বা ডিপ্লয় সিস্টেম ভাঙবে না।
