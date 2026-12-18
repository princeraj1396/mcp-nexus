# AIID-Phase-01 Log — Schema, 5-Char Short ID, AI Instructions, Groups & Settings D1/Node Storage

- **Date:** `2026-12-18`
- **Status:** `COMPLETED`
- **Scope Lock:** `schema.sql`, `src/types.ts`, `src/utils/crypto.ts`, `src/storage/d1.ts`, `scripts/cf-auto-setup.mjs`, `server.ts` *(plus schema count/column assertions in `tests/cf-pages.test.ts`)*

## What Was Implemented

1. **`schema.sql` (DDL statements `8 -> 11`):**
   - Added `short_id TEXT UNIQUE` and `ai_instruction TEXT NOT NULL DEFAULT ''` to `mcp_servers`.
   - Added `CREATE UNIQUE INDEX IF NOT EXISTS idx_mcp_servers_short_id ON mcp_servers (short_id);`.
   - Added `mcp_groups` table (`name PRIMARY KEY`, `description`, `ai_instruction`, `created_at`, `updated_at`) for persistent Group Identity even before servers are assigned.
   - Added `gateway_settings` table (`key PRIMARY KEY`, `value`, `updated_at`) for gateway-wide settings including `master_ai_instruction`.
2. **`src/types.ts`:**
   - Added optional `short_id` and `ai_instruction` fields to `McpServerRecord` and `McpServerPublicInfo`.
   - Extended `McpGroupSummary` with optional `description` and `ai_instruction`.
   - Added `McpGroupRecord`, `GatewaySettingRecord`, and `McpAgentContext.masterInstruction`.
3. **`src/utils/crypto.ts`:**
   - Exported `generateShortId(length = 5)` using 100% Web-Standard `crypto.getRandomValues` over the 32-character unambiguous Crockford-style alphabet `ABCDEFGHJKLMNPQRSTUVWXYZ23456789` (`& 31` bitmask, zero bias).
4. **`src/storage/d1.ts`:**
   - Added `MASTER_AI_INSTRUCTION_KEY`, `SHORT_ID_REGEX`, `MAX_AI_INSTRUCTION_LENGTH` (`2000`), `MAX_MASTER_INSTRUCTION_LENGTH` (`10000`), `normalizeShortId`, and collision-safe `allocateUniqueShortId` (up to 8 retries).
   - Added `resolveMcpServerByIdentifier(db, identifier)` matching exact `alias` OR case-insensitive 5-character `short_id`.
   - Upgraded `upsertMcpServer`, `updateMcpServerMeta`, `getMcpServerByAlias`, and `listMcpServers` with lazy `short_id` backfill (only when `row.short_id === null || row.short_id === ""`), preserving legacy 5-arg and 11-arg SQL paths alongside `isMissingSchemaUpgradeError` compatibility fallbacks.
   - Upgraded `listGroups` to merge `mcp_groups` metadata with `mcp_servers` counts; added `getMcpGroup`, `upsertMcpGroup` (preserving omitted fields on update), `deleteMcpGroup` (protecting `"General"` and reassigning servers safely to `"General"`), `getGatewaySetting`, and `setGatewaySetting`.
5. **`scripts/cf-auto-setup.mjs`:**
   - Added idempotent D1 auto-migration entries for `short_id` (`ALTER TABLE mcp_servers ADD COLUMN short_id TEXT;`), `ai_instruction`, and `CREATE UNIQUE INDEX IF NOT EXISTS idx_mcp_servers_short_id ON mcp_servers (short_id);`.
6. **`server.ts` (`LocalSnapshotState` & `createInMemoryD1`):**
   - Added `groups` and `settings` Maps, snapshot persistence (`load`/`save`), and D1 SQL emulation (`mcp_groups`, `gateway_settings`, `short_id`/`ai_instruction` insert/update/select, `idx_mcp_servers_short_id` support).
7. **`tests/cf-pages.test.ts`:**
   - Updated DDL statement count expectation (`8 -> 11`), added `"short_id"` / `"ai_instruction"` to up-to-date `PRAGMA table_info(mcp_servers)` mocks, and updated the legacy column-upgrade test count (`6 -> 8`).

## Verification Proof
- `compile_applet` (`npm run build` / `tsc --noEmit`): PASS (`0` errors)
- `lint_applet` (`tsc --noEmit`): PASS (`0` errors)
- `npm test` (`vitest run`): PASS (`9 / 9` files, `78 / 78` tests)
- `npm run build:pages`: PASS (`dist/_routes.json` built cleanly)
- `grep -rnE "node:" src/`: PASS (`0` Node.js imports in `src/`)
