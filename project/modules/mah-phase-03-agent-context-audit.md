# Module Breakdown — `MAH-Phase-03` (`schema.sql`, `scripts/cf-auto-setup.mjs`, `server.ts`, `src/types.ts`, `src/storage/d1.ts`, `src/index.ts`, `src/server.ts`, `src/admin/routes.ts`, `src/admin/ui.ts`)

## 1. Domain Types & Schema Contracts (`src/types.ts`, `schema.sql`, `scripts/cf-auto-setup.mjs`)
- **`McpAgentContext` (`src/types.ts`):**
  - `agentName?: string`: Sanitized caller agent label (max 64 chars).
  - `readOnly?: boolean`: When `true`, blocks mutating meta-tools (`connect_mcp`, `edit_mcp`, `disconnect_mcp`).
  - `allowedGroups?: string[]`: Case-insensitive allow-list restricting `list_mcps` visibility and `call_tool` execution to matching `group_name` servers.
- **`ExecutionLogInput` / `ExecutionLogRecord` (`src/types.ts`):** Extended with optional `agent_name`.
- **`schema.sql` & `scripts/cf-auto-setup.mjs`:**
  - `execution_logs` defines `agent_name TEXT NOT NULL DEFAULT ''` within the existing 8-statement `schema.sql`.
  - `applyD1Schema()` runs a second `PRAGMA table_info(execution_logs)` migration pass (`REQUIRED_EXECUTION_LOG_COLUMNS`) + creates `idx_execution_logs_agent_name`.

## 2. Storage & Local Dev Mock (`src/storage/d1.ts`, `server.ts`)
- **`isMissingAgentNameColumnError(error)` (`src/storage/d1.ts`):** Matches D1/SQLite `no such column: agent_name` / `has no column named agent_name`.
- **`logToolExecution(db, log)` (`src/storage/d1.ts`):** Writes 7-column `INSERT` including trimmed `agent_name` (binding `agent_name` as the 7th parameter so callers destructuring the first 6 parameters remain compatible); seamlessly falls back to 6-column legacy `INSERT` on un-migrated databases.
- **`listExecutionLogs(db, { alias, agent, limit })` (`src/storage/d1.ts`):** Dynamically composes `WHERE` filters for `alias` and `agent_name`; falls back cleanly on un-migrated databases (returning `[]` when `agent` filter is active or normalized `agent_name: ""` rows otherwise).
- **`createInMemoryD1` (`server.ts`):** Stores 7th bound parameter `agent_name` in `execution_logs` and evaluates `alias = ?` + `agent_name = ?` predicates sequentially on `SELECT ... FROM execution_logs`.

## 3. HTTP Extraction, Server Isolation & Admin Logs UI (`src/index.ts`, `src/server.ts`, `src/admin/routes.ts`, `src/admin/ui.ts`)
- **`extractMcpAgentContext(c)` (`src/index.ts`):** Reads query params (`agent`, `readonly`, `groups`) with header fallbacks (`x-mcp-agent`, `x-mcp-readonly`, `x-mcp-groups`) inside `handleMcpRequest`.
- **`createMasterMcpServer(env, context?)` (`src/server.ts`):**
  - `sanitizeAgentName`, `normalizeAllowedGroups`, `isGroupAllowed`, `readOnlyErrorResponse`, and `isUnauthorizedRemoteCallError`.
  - Enforces `isReadOnly` guard on `connect_mcp`, `edit_mcp`, and `disconnect_mcp`.
  - Enforces `allowedGroupSet` scoping on `list_mcps` and `call_tool`.
  - Wires 1-time `forceRefresh: true` OAuth `401` retry directly inside `call_tool` (combining retry errors with redacted initial `401` info) and records `agent_name: normalizedAgentName` on both success and failure log writes.
- **`GET /api/admin/logs` (`src/admin/routes.ts`) & `loadLogsPane()` (`src/admin/ui.ts`):** Supports `?agent=` filter and displays `[agent: <name>]` tags inline inside log headers when present.
