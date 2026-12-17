# CP-Phase-04 Module Breakdown — AI Agent Full-Parity Meta-Tools

## 1. `src/server.ts` (`createMasterMcpServer`)
Registers 6 MCP meta-tools sharing D1/R2 state with the upcoming Control Panel API:
1. `connect_mcp`: Adds/reconnects remote MCP servers with `group`, `description`, and `authType` (`none` | `bearer` | `oauth2`), validates group names upfront, preserves existing Bearer or OAuth 2.0 credentials on reconnect (via `resolveServerAuthHeader`), and discovers + caches tool schemas.
2. `edit_mcp`: Edits an existing server by `alias` — supports renaming (`newAlias` with duplicate conflict guard), moving `group`, updating `description`, SSRF-checked `url` updates, changing `transport`, updating `authHeader`, clearing credentials (`clearAuth`), or re-probing remote tools (`refreshTools`).
3. `list_mcps`: Lists connected servers filtered by optional `alias` and/or `group`, with `includeSchemas` compact toggle, formatting `Group`, `Description`, `Auth Mode`, and tool schemas.
4. `call_tool`: Looks up server record, resolves credentials via `resolveServerAuthHeader` (seamlessly supporting No-Auth, Bearer, and OAuth 2.0 with automatic refresh), invokes remote tool, redacts secrets on error/offload, logs telemetry to `execution_logs`, and offloads `>15,000`-char payloads to R2.
5. `disconnect_mcp`: Deletes server record and credentials from D1.
6. `read_r2_output`: Reads paginated chunks from R2.

## 2. `src/storage/d1.ts` (Auth-Type Consistency Updates)
- `upsertMcpServer` (5-binding compatibility path): Derives `auth_type` in SQL (`CASE WHEN ?4 IS NOT NULL AND ?4 != '' THEN 'bearer' ELSE 'none' END`) while preserving exact 5-parameter bindings.
- `listMcpServers`: Ensures `row.auth_type` defaulting to `'none'` when `has_auth === 1` resolves to `"bearer"`.
