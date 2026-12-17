# MAH-Phase-04 Log — Multi-Agent Regression Tests, Full Documentation & BASELINE-07 Freeze

- **Date:** `2026-12-17`
- **Phase:** `MAH-Phase-04` (Multi-Agent Hardening Initiative, Scope-Locked)
- **Baseline:** `BASELINE-06` -> `MAH-Phase-01` -> `MAH-Phase-02` -> `MAH-Phase-03` -> **`BASELINE-07`**
- **Strict Scope Lock:** `tests/**`, `docs/**`, `project/**`, `notes/**` (Zero edits to `src/**`, `functions/**`, `server.ts`, `schema.sql`, or `scripts/**`).

---

## 1. What Was Implemented

1. **Automated Vitest Regression Coverage Across 7 Test Suites (`tests/**`):**
   - `tests/oauth.test.ts` (6 tests): Added multi-agent tests verifying single-flight token refresh coalescing (`1` outbound token fetch across concurrent callers on the same alias), cross-isolate D1 token rotation race recovery when upstream returns `invalid_grant`, and `forceRefresh: true` bypassing valid `expiresAt`.
   - `tests/d1.test.ts` (6 tests): Added tests verifying `logToolExecution` and `listExecutionLogs` with `agent_name`, plus graceful fallback on un-migrated D1 databases throwing `no such column: agent_name` (falling back to legacy 6-column `INSERT` and 8-column `SELECT`).
   - `tests/server.test.ts` (6 tests): Added comprehensive test verifying `McpAgentContext` (`agentName: "cursor"`, `readOnly: true`, `allowedGroups: ["Work"]`), enforcing rejection of mutating tools (`connect_mcp`, `edit_mcp`, `disconnect_mcp`) with `isError: true` (`Read-only agent mode`), group isolation on `list_mcps` and `call_tool`, `agent_name` audit logging, and live 1-time `forceRefresh: true` retry on `401 Unauthorized` during `call_tool`.
   - `tests/index.test.ts` (7 tests): Added test verifying extraction of opt-in `?agent=`, `?readonly=true`, and `?groups=Work,DevTools` query parameters and `x-mcp-agent`, `x-mcp-readonly`, and `x-mcp-groups` headers.
   - `tests/admin.test.ts` (3 tests): Updated execution logs mock for sequential `alias` and `agent_name` binding and added `GET /api/admin/logs?agent=cursor` query test.
   - `tests/transport.test.ts` (30 tests): Added tests verifying `parseRetryAfterSeconds` clamping and parsing, `formatUpstreamHttpError` for `429` with `Retry-After` and `502`/`503`/`504`, body cancellation on `429`/`5xx`, and 1-time transient `503` retry on idempotent `discoverRemoteMcp` while verifying mutating `executeRemoteTool` never auto-retries `503`.
   - `tests/cf-pages.test.ts` (11 tests): Added test verifying `scripts/cf-auto-setup.mjs` additive migration on legacy D1 databases missing `agent_name` column, running `ALTER TABLE execution_logs ADD COLUMN agent_name TEXT NOT NULL DEFAULT '';` and `CREATE INDEX IF NOT EXISTS idx_execution_logs_agent_name ON execution_logs (agent_name);`.

2. **Full Documentation Synchronization (`docs/**`):**
   - `docs/ARCHITECTURE.md`: Documented `McpAgentContext`, 6 meta-tools opt-in multi-agent scoping, `call_tool` `401` retry, and additive `execution_logs.agent_name` column with `idx_execution_logs_agent_name`.
   - `docs/guides/gateway-overview.md`: Documented opt-in per-agent query parameters (`?agent=`, `?readonly=true`, `?groups=`) and header fallbacks (`x-mcp-*`), plus `/api/admin/logs?agent=` filtering.
   - `docs/guides/meta-tools.md`: Documented `readOnly` mode blocks (`isError: true`) on mutating tools, `?groups=` scoping on `list_mcps` and `call_tool`, and single-flight refresh + `401` retry in `call_tool`.
   - `docs/guides/transport-and-storage.md`: Documented dual-transport resolution, `401`/`429` SSE skip, safe `Retry-After` parsing, idempotent `discoverRemoteMcp` retry vs non-retry on mutating `call_tool`, single-flight OAuth refresh deduplication, D1 rotation race recovery, and un-migrated D1 fallback.
   - `docs/guides/control-panel-and-oauth.md`: Documented subtle `[agent: <name>]` badge in Activity & R2 Logs drawer and programmatic `/api/admin/logs?agent=` endpoint.
   - `docs/workflows/index.md`: Added Workflow #6 detailing how to connect multiple AI agents concurrently with optional read-only or group scoping.
   - `docs/help/troubleshooting.md`: Added troubleshooting entries for `429 Too Many Requests`, `502/503/504`, `Read-only agent mode`, and `Access denied ... outside this agent's allowed groups`.
   - `docs/help/faq.md`: Added FAQ entry explaining concurrent multi-agent connections, single-flight refresh coalescing, and agent scoping.
   - `docs/getting-started/installation.md`: Updated automated test suite count from 71 to 78 tests across 9 test suites.

3. **Baseline Freeze (`BASELINE-07`):**
   - Froze `notes/BASELINE/07_MULTI_AGENT_HARDENED_BASELINE_FREEZE.md` as the canonical active baseline snapshot.
   - Updated `notes/BASELINE/MANIFEST.md` marking `BASELINE-06` superseded and `BASELINE-07` active.
   - Updated `notes/multi-agent-hardening-plan/003-PHASE-COMPLETION-LOG.md` (4 of 4 phases completed), `004-ERROR-HANDLING-MATRIX.md` (all `ERR-MAH-01..06` active), and `005-ACTUAL-IMPLEMENTATION-STATUS.md` (78 of 78 tests, empty pending backlog).

---

## 2. Verification Proof

- **Vitest Automated Suite (`npm test`):** **9 / 9 suites, 78 / 78 tests PASSED** (0 failures, 100% pass rate)
- **Zero Node Built-in Imports in `src/` or `functions/`:** Verified (`ZERO_NODE_BUILTINS_OK`)
- **Cloudflare Pages Output Build (`npm run build:pages`):** Verified
- **Wrangler Functions Build (`wrangler pages functions build`):** Verified
- **Manifest Consistency:** Every directory under `notes/`, `project/`, and `docs/` contains valid `README.md` and `MANIFEST.md` files.
