# MAH-Phase-03 Log — Opt-In Per-Agent Context, `agent_name` Migration, `call_tool` 401 Retry & Logs Badge

- **Date:** `2026-12-17`
- **Phase:** `MAH-Phase-03` (Multi-Agent Hardening Initiative, Scope-Locked)
- **Baseline:** `BASELINE-06` -> `MAH-Phase-01` -> `MAH-Phase-02` -> **`MAH-Phase-03`**

---

## 1. Exact Scope-Locked Files Modified
1. `schema.sql`
2. `scripts/cf-auto-setup.mjs`
3. `src/types.ts`
4. `src/storage/d1.ts`
5. `server.ts`
6. `src/server.ts`
7. `src/index.ts`
8. `src/admin/routes.ts`
9. `src/admin/ui.ts`

*(Zero edits to `src/proxy/*`, `src/admin/auth.ts`, `functions/*`, `tests/**`, or `docs/**` — preserved strictly per `MAH-Phase-03` Scope Lock.)*

---

## 2. What Was Implemented
1. **Additive `agent_name` Schema & Migration (`schema.sql`, `scripts/cf-auto-setup.mjs`, `src/types.ts`, `server.ts`):**
   - Added `agent_name TEXT NOT NULL DEFAULT ''` to `execution_logs` in `schema.sql` while keeping `schema.sql` at exactly 8 DDL statements (`CREATE INDEX IF NOT EXISTS idx_execution_logs_agent_name ON execution_logs (agent_name);` is executed automatically in `scripts/cf-auto-setup.mjs`).
   - Added `REQUIRED_EXECUTION_LOG_COLUMNS` + `PRAGMA table_info(execution_logs)` migration pass inside `applyD1Schema` (`scripts/cf-auto-setup.mjs`) so existing Cloudflare `mcp-nexus-db` databases upgrade cleanly during deployment.
   - Extended `ExecutionLogInput` & `ExecutionLogRecord` in `src/types.ts` with `agent_name`, exported `McpAgentContext`, and updated `createInMemoryD1` (`server.ts`) to store & filter `agent_name`.
2. **Defensive Un-Migrated D1 Fallback (`src/storage/d1.ts`):**
   - Updated `logToolExecution` & `listExecutionLogs(db, { alias, agent, limit })` with `isMissingAgentNameColumnError(...)` detection so pre-migration D1 isolates transparently fall back to legacy 6-column `INSERT` / 8-column `SELECT` without throwing.
3. **Opt-In Per-Agent Scoping & `call_tool` `401` Recovery (`src/index.ts`, `src/server.ts`):**
   - Added `extractMcpAgentContext(c)` in `src/index.ts` reading optional `?agent=`, `?readonly=true|1|yes`, `?groups=Work,DevTools` query params (with `x-mcp-agent`, `x-mcp-readonly`, `x-mcp-groups` header fallbacks) and forwarding `agentContext` into `createMasterMcpServer(c.env, agentContext)`.
   - Default connections without query/header context retain 100% identical behavior to `BASELINE-06`.
   - Enforced `readOnly` blocks (`isError: true`) on mutating meta-tools (`connect_mcp`, `edit_mcp`, `disconnect_mcp`), `allowedGroups` filtering on `list_mcps` + `call_tool`, `agent_name` logging inside `call_tool`, and 1-time `forceRefresh: true` OAuth `401` retry directly inside `call_tool` while keeping redacted secret output intact.
4. **Control Panel API & Logs Visibility (`src/admin/routes.ts`, `src/admin/ui.ts`):**
   - Added optional `?agent=` filtering to `GET /api/admin/logs`.
   - Rendered subtle `[agent: <name>]` badges in `loadLogsPane()` whenever `entry.agent_name` is non-empty.

---

## 3. Verification Proof
- `compile_applet`: **PASSED**
- `lint_applet` (`tsc --noEmit`): **PASSED**
- `npm run build:pages`: **PASSED**
- `npm test`: **9 / 9 suites, 71 / 71 tests PASSED**
- `ZERO_NODE_BUILTINS_OK` & `WRANGLER_PAGES_FUNCTIONS_OK`: **PASSED**
- Live `VITEST=true npx tsx` runtime smoke check (`MAH_PHASE_03_SMOKE_OK`): **PASSED** (verified `readonly` blocks, `groups=Work` isolation, `listExecutionLogs({ agent })` filtering, and legacy un-migrated D1 `no such column: agent_name` fallback).
