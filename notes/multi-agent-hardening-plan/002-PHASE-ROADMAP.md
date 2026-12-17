# 002 — Multi-Agent Hardening A–Z Phase Roadmap (`MAH-Phase-01` .. `MAH-Phase-04`)

- **Anchored Baseline:** `BASELINE-06` (`notes/BASELINE/06_MULTI_AGENT_PRE_UPGRADE_BASELINE_FREEZE.md`)
- **Non-Breaking Guarantee:** Standard Master Gateway URLs (`/:secret/mcp`, `/:secret/sse`), all 6 MCP meta-tools, `/admin` Control Panel layout, Cloudflare Pages `functions/[[path]].ts`, D1/R2 crypto, and Node local server remain 100% backward-compatible.

---

## Phase 1 (`MAH-Phase-01`) — Concurrent OAuth 2.0 Single-Flight Refresh & `401` Auto-Retry
- **Solves:** Finding `MAH-01`
- **Strict Scope Lock:** `src/proxy/oauth.ts`, `src/proxy/client.ts` (+ `project/` & `notes/` completion log)
- **Exact Changes:**
  1. In `src/proxy/oauth.ts`:
     - Add optional `forceRefresh?: boolean` to `resolveServerAuthHeader`.
     - Add in-flight per-alias Promise coalescing (`inFlightOAuthRefreshes: Map<string, Promise<ResolvedServerAuth>>` keyed by `${alias}:${encrypted_oauth_tokens ?? ""}`) so concurrent agents hitting an expired token share a single upstream refresh call rather than colliding on rotating refresh tokens.
     - Inside the refresh failure catch path, re-query `getMcpServerByAlias(db, record.alias)`: if another edge isolate rotated `encrypted_oauth_tokens` in D1 moments earlier and it is now valid, decrypt and return that fresh bundle instead of throwing `invalid_grant`.
  2. In `src/proxy/client.ts`:
     - Add `isUnauthorizedRemoteError(error)` helper checking HTTP `401` / `"Unauthorized"` / `"invalid_token"` patterns.
     - In `discoverRemoteMcpForRecord` and `executeRemoteToolForRecord`: when `record.auth_type === "oauth2"` and an attempt throws an unauthorized `401` error, automatically invoke `resolveServerAuthHeader({ ..., forceRefresh: true })` **once** and retry the remote call with the fresh token (zero infinite loops; secrets still appended to `secretsToRedact`).
- **Verification Gate:** `compile_applet`, `lint_applet`, `npm run build:pages`, `npm test`, live `tsx` smoke check for single-flight refresh & `401` retry.

---

## Phase 2 (`MAH-Phase-02`) — Transient `502`/`503`/`504` Discovery Retry & `429` Rate-Limit Error Clarity
- **Solves:** Finding `MAH-02`
- **Strict Scope Lock:** `src/proxy/transport.ts`, `src/proxy/client.ts` (+ `project/` & `notes/` completion log)
- **Exact Changes:**
  1. In `src/proxy/transport.ts`:
     - Inside `createSafeFetch` (`lines 198-200`), when response status is `429`, read safe `Retry-After` header (numeric seconds capped/parsed cleanly, zero secret leakage), cancel response body, and throw an explicit rate-limit error (`Remote MCP returned 429 Too Many Requests...`), or attach clear status classification for `502`/`503`/`504` upstream outages so neither AI agents nor `/admin` see garbled SDK tracebacks.
     - Keep SSRF `validateRemoteMcpUrl`, `MAX_REDIRECTS = 3`, cross-origin `Authorization` stripping, and `12s` connect timeout untouched.
  2. In `src/proxy/client.ts`:
     - Add bounded 1-time transient backoff retry (`~300ms`) **exclusively** inside `discoverRemoteMcp` (`tools/list`, guaranteed idempotent read) for transient `502`/`503`/`504` or connection reset errors.
     - **Explicit Safety Rule:** `executeRemoteTool` (`tools/call`) **never** auto-retries generic `5xx`/network drops so non-idempotent remote tool mutations are never duplicated across upstream timeouts.
- **Verification Gate:** `compile_applet`, `lint_applet`, `npm run build:pages`, `npm test`.

---

## Phase 3 (`MAH-Phase-03`) — Opt-In Per-Agent Context (`agent`, `readonly`, `groups`), `agent_name` Audit Column & Logs Visibility
- **Solves:** Finding `MAH-03`
- **Strict Scope Lock:** `schema.sql`, `scripts/cf-auto-setup.mjs`, `server.ts`, `src/types.ts`, `src/storage/d1.ts`, `src/server.ts`, `src/index.ts`, `src/admin/routes.ts`, `src/admin/ui.ts` (+ `project/` & `notes/` completion log)
- **Exact Changes:**
  1. **Schema & Zero-Breakage Migration (`schema.sql`, `scripts/cf-auto-setup.mjs`, `server.ts`, `src/types.ts`):**
     - Add `agent_name TEXT NOT NULL DEFAULT ''` to `execution_logs` in `schema.sql` (+ index `idx_execution_logs_agent_name` if appropriate, using `CREATE INDEX IF NOT EXISTS`).
     - Add `REQUIRED_EXECUTION_LOG_COLUMNS` (`agent_name`) to `scripts/cf-auto-setup.mjs` so existing Cloudflare D1 `mcp-nexus-db` databases upgrade additively on next build.
     - Extend `ExecutionLogInput` & `ExecutionLogRecord` in `src/types.ts` with optional `agent_name?: string | null` and `McpAgentContext { agentName?: string; readOnly?: boolean; allowedGroups?: string[]; }`.
     - Update `createInMemoryD1` in `server.ts` so `INSERT INTO execution_logs` stores `agent_name` safely (default `""`) and `SELECT ... FROM execution_logs` filters by `agent_name` when queried.
  2. **Defensive D1 Read/Write Fallback (`src/storage/d1.ts`):**
     - `logToolExecution` writes `agent_name`; if an un-migrated SQLite/D1 throws `no such column: agent_name`, falls back transparently to the legacy 6-column `INSERT` (same fallback pattern in `listExecutionLogs` `SELECT`, defaulting `agent_name: ""`).
     - Extend `listExecutionLogs(db, { alias, agent, limit })` with optional `agent` filter.
  3. **Opt-In Per-Agent Isolation & Audit (`src/index.ts`, `src/server.ts`):**
     - In `src/index.ts` (`handleMcpRequest`): extract normalized opt-in context from query params (`?agent=`, `?readonly=true|1`, `?groups=Work,DevTools`) or headers (`x-mcp-agent`, `x-mcp-readonly`, `x-mcp-groups` — query param overrides header cleanly, strict length/charset sanitization for `agentName` max `64` chars) and call `createMasterMcpServer(c.env, agentContext)`.
     - When no query/header context is sent, default context is `{ agentName: "", readOnly: false, allowedGroups: undefined }` -> **100% identical** to `BASELINE-06`.
     - In `src/server.ts`:
       - When `readOnly === true`: `connect_mcp`, `edit_mcp`, and `disconnect_mcp` reject cleanly with `{ isError: true, content: [{ text: "Read-only agent mode: tool '<name>' is disabled for this connection." }] }`.
       - When `allowedGroups` has entries: `list_mcps` filters visible servers to `allowedGroups` (plus rejects explicit out-of-scope `group` query cleanly or returns 0 matches), and `call_tool` denies access with `isError: true` if `record.group_name` is outside `allowedGroups`.
       - Pass `agent_name: context?.agentName ?? ""` into every `logToolExecution(...)` call inside `call_tool`.
       - Note in `call_tool`: wire `executeRemoteToolForRecord` so MCP `call_tool` benefits from `MAH-Phase-01`'s `401` forced OAuth refresh retry too! (Check exact behavior: `src/server.ts` currently calls `resolveServerAuthHeader` + `executeRemoteTool` directly at lines 847-860; switching it to `executeRemoteToolForRecord` or keeping `secretsToRedact` synced enables `401` retry in live MCP `call_tool` without duplicating logic!)
  4. **Minimal Control Panel Logs Visibility (`src/admin/routes.ts`, `src/admin/ui.ts`):**
     - `GET /api/admin/logs` accepts optional `?agent=` query parameter.
     - `loadLogsPane()` in `src/admin/ui.ts` displays a subtle mono `[agent: <name>]` tag inside existing `.log-item` headers whenever `entry.agent_name` is present (zero new columns/modals/layout shifts).
- **Verification Gate:** `compile_applet`, `lint_applet`, `npm run build:pages`, `npm test`, `wrangler pages functions build`.

---

## Phase 4 (`MAH-Phase-04`) — Regression Tests, Docs/Project Sync & `BASELINE-07` Freeze
- **Solves:** Automated proof & documentation parity
- **Strict Scope Lock:** `tests/**`, `docs/**`, `project/**`, `notes/**` (Zero runtime edits!)
- **Exact Changes:**
  1. Add comprehensive Vitest tests covering `MAH-Phase-01`..`03` (concurrent OAuth refresh coalescing, D1 rotation race recovery, `401` retry, `429 Retry-After` parsing, read-only `discoverRemoteMcp` `503` retry vs non-retry on `callTool`, `readonly` agent tool blocks, `allowedGroups` isolation, `agent_name` audit logging + un-migrated D1 column fallback, `cf-auto-setup` `execution_logs` migration, and `/api/admin/logs?agent=` filtering).
  2. Synchronize `docs/` (multi-agent connection guide, query parameters `?agent=...&readonly=true&groups=...`, updated test counts, troubleshooting), `project/` logs/modules + `MANIFEST.md` files, `003..005` in `notes/multi-agent-hardening-plan/`, and freeze `notes/BASELINE/07_MULTI_AGENT_HARDENED_BASELINE_FREEZE.md`.
- **Verification Gate:** Final `compile_applet` + `lint_applet`, `npm run build:pages`, full `npm test`, `wrangler pages functions build functions`, `ZERO_NODE_BUILTINS_OK`, `ALL_DIR_MANIFESTS_OK`.

---

## বাংলা সারসংক্ষেপ (ধাপে ধাপে রোডম্যাপ)
1. **`MAH-Phase-01`:** Concurrent OAuth 2.0 single-flight refresh (একই সময়ে ২টি এজেন্ট কল করলে ডাবল রিফ্রেশ আটকাবে) + মেয়াদের আগে টোকেন বাতিল হলে `401`-এ ১ বার অটো-রিফ্রেশ রিট্রাই।
2. **`MAH-Phase-02`:** রিমোট `429 Rate Limit` (`Retry-After`) ও `502/503/504` স্পষ্ট এরর মেসেজ + শুধু নিরাপদ `tools/list` ডিসকভারিতে ১ বার transient retry (`call_tool` রাইট-অপারেশন ডুপ্লিকেট রিট্রাই থেকে সুরক্ষিত থাকবে)।
3. **`MAH-Phase-03`:** ঐচ্ছিক per-agent কনটেক্সট (`?agent=cursor&readonly=true&groups=Work`), `execution_logs`-এ নিরাপদ additive `agent_name` কলাম (লাইভ `mcp-nexus-db` মাইগ্রেশন + fallback সহ), এবং Logs প্যানেলে `[agent: ...]` ব্যাজ। আগের `/:secret/mcp` URL কোনো পরিবর্তন ছাড়াই একইভাবে কাজ করবে।
4. **`MAH-Phase-04`:** সব নতুন ফিচার ও এরর হ্যান্ডলিংয়ের অটোমেটেড টেস্ট, `docs/` + `project/` সিঙ্ক, এবং `BASELINE-07` ফ্রিজ।
