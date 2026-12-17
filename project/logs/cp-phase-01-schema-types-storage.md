# CP-Phase-01 Log — Schema, Domain Types & Group/Logs D1 Storage

- **Date:** `2026-12-17`
- **Status:** `COMPLETED`
- **Scope Lock:** `schema.sql`, `src/types.ts`, `src/storage/d1.ts`, `server.ts` (`createInMemoryD1` only)

## What Was Implemented

1. **`schema.sql`:**
   - Added `group_name TEXT NOT NULL DEFAULT 'General'`, `description TEXT NOT NULL DEFAULT ''`, `auth_type TEXT NOT NULL DEFAULT 'none'`, `encrypted_oauth_config TEXT`, `encrypted_oauth_tokens TEXT`, and `oauth_expires_at TEXT` to `mcp_servers`.
   - Added `idx_mcp_servers_group` index on `mcp_servers (group_name)`.
   - Added `oauth_states` table (`state`, `alias`, `code_verifier`, `redirect_uri`, `expires_at`, `created_at`) + `idx_oauth_states_expires_at`.
2. **`src/types.ts`:**
   - Added `AuthType`, `OAuth2GrantType`, `OAuthStatus`, `OAuth2Config`, `OAuth2TokenBundle`, `McpGroupSummary`, `ExecutionLogRecord`, and `OAuthStateRecord`.
   - Extended `McpServerRecord` (backward-compatible optional fields) and `McpServerPublicInfo` (`group_name`, `description`, `auth_type`, `oauth_status`, `oauth_expires_at`).
3. **`src/storage/d1.ts`:**
   - Added `DEFAULT_GROUP_NAME = "General"` and `normalizeGroupName(group?)` (validates 1–40 safe characters).
   - Updated `upsertMcpServer` preserving the 5-argument SQL path for legacy/existing callers while supporting full extended columns via parameterized queries.
   - Added `updateMcpServerMeta`, `updateOAuthTokens`, `listMcpServers(db, { group })`, `listGroups`, `listExecutionLogs`, `saveOAuthState`, and `consumeOAuthState`.
4. **`server.ts` (`createInMemoryD1` only):**
   - Mirrored all new columns, `UPDATE mcp_servers`, `UNIQUE` alias rename protection, `GROUP BY group_name`, `execution_logs` `SELECT`, and `oauth_states` persistence/consumption.

## Verification Proof
- `npm run build` (`tsc --noEmit`): PASS (`0` errors)
- `npm run lint` (`tsc --noEmit`): PASS (`0` errors)
- `npm test` (`vitest run`): PASS (`6 / 6` files, `50 / 50` tests)
