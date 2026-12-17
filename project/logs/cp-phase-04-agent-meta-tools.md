# CP-Phase-04 Log — AI Agent Full-Parity Meta-Tools

- **Date:** `2026-12-17`
- **Status:** `COMPLETED`
- **Scope Lock:** `src/server.ts`, `src/storage/d1.ts`

## What Was Implemented

1. **`src/server.ts`:**
   - **Extended `connect_mcp`:** Added optional `group` (validated via `normalizeGroupName`, defaulting to `"General"`), `description` (trimmed max 500 chars), and `authType` (`"none" | "bearer" | "oauth2"`). Uses `resolveServerAuthHeader` when reconnecting so existing Bearer or OAuth 2.0 credentials (including refreshed tokens) are preserved unless `clearAuth=true`, while keeping the 5-binding `upsertMcpServer` path intact when no extended fields are used or stored.
   - **Added `edit_mcp` (6th meta-tool):** Supports `alias`, `newAlias` (collision-checked before mutation), `group`, `description`, `url` (SSRF-validated via `validateRemoteMcpUrl`), `transport`, `authHeader` (encrypts at rest & sets `auth_type = "bearer"`), `clearAuth` (clears Bearer & OAuth columns, switches to `"none"`), and `refreshTools` (re-probes remote server and refreshes `tools_cache`).
   - **Extended `list_mcps`:** Added optional `group` filter (`listMcpServers(env.DB, { group })`), plus `Group`, optional `Description`, and `Auth Mode` (`oauth2 (<oauth_status>)` / `bearer` / `none`) in formatted output.
   - **Upgraded `call_tool`:** Resolves outbound `Authorization` headers via `resolveServerAuthHeader` (`src/proxy/oauth.ts`) for `none`, `bearer`, and `oauth2` servers (with auto-refresh & D1 token persistence), and passes all resolved OAuth/Bearer secrets into `secretsToRedact` before R2 offload, `execution_logs`, and error responses.
2. **`src/storage/d1.ts`:**
   - Updated the 5-binding `upsertMcpServer` SQL to derive `auth_type` (`'bearer'` vs `'none'`) from `encrypted_auth` in SQLite/D1 while keeping exact 5-parameter bindings.
   - Refined `listMcpServers` `authType` projection so rows with `auth_type = 'none'` and `has_auth = 1` still surface accurately as `"bearer"`.

## Verification Proof
- `npm run build` (`tsc --noEmit`): PASS (`0` errors)
- `npm run lint` (`tsc --noEmit`): PASS (`0` errors)
- `npm test` (`vitest run`): PASS (`6 / 6` files, `50 / 50` tests)
- Runtime `Client.listTools()` check: Confirmed all 6 meta-tools (`connect_mcp`, `edit_mcp`, `list_mcps`, `call_tool`, `disconnect_mcp`, `read_r2_output`) and full Zod JSON schemas serialize cleanly.
- Zero Node.js built-ins grep check on `src/`: PASS.
