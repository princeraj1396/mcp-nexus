# CF-Auto-Setup Patch-01 — Run `ALTER TABLE` Migrations Before `CREATE INDEX`

- **Date:** `2026-12-18`
- **Severity:** Critical (Blocked Cloudflare Pages rebuild against existing D1 databases)
- **Error Observed in Cloudflare Pages Build Log:**
  ```
  [cf-auto-setup] D1 'mcp-nexus-db' ready (reused: 0873ff3c-6e6c-4259-80c4-a0a9e8c8586a).
  [cf-auto-setup] Error: Cloudflare API error (400) on POST /d1/database/0873ff3c-6e6c-4259-80c4-a0a9e8c8586a/query: 7500: no such column: short_id at offset 77: SQLITE_ERROR
  ```
- **Scope Lock (Files Modified):**
  - `scripts/cf-auto-setup.mjs`
  - `tests/cf-pages.test.ts`
  - `project/logs/cf-autosetup-patch-01-index-order.md`
  - `project/logs/MANIFEST.md`
- **Untouched:** `src/**`, `schema.sql`, `server.ts`, `wrangler.toml`, `package.json`, `functions/**`.

---

## Root Cause
`schema.sql` contains `CREATE UNIQUE INDEX IF NOT EXISTS idx_mcp_servers_short_id ON mcp_servers (short_id);` (and `idx_mcp_servers_group`). Previously, `applyD1Schema()` in `scripts/cf-auto-setup.mjs` executed **all** statements in `schema.sql` (including `CREATE INDEX`) **before** querying `PRAGMA table_info(mcp_servers)` and running `ALTER TABLE mcp_servers ADD COLUMN short_id TEXT;`. On an existing D1 database created before `AIID-Phase-01`, `CREATE TABLE IF NOT EXISTS mcp_servers` was a no-op, so SQLite rejected `idx_mcp_servers_short_id` with `no such column: short_id`.

## Fix Applied
1. Partitioned `schema.sql` DDL inside `applyD1Schema()` into non-index statements (`CREATE TABLE`) and index statements (`CREATE [UNIQUE] INDEX`).
2. Executed strictly in safe SQLite migration order:
   1. `CREATE TABLE IF NOT EXISTS ...`
   2. `PRAGMA table_info(mcp_servers)` + missing `ALTER TABLE mcp_servers ADD COLUMN ...`
   3. `PRAGMA table_info(execution_logs)` + missing `ALTER TABLE execution_logs ADD COLUMN ...`
   4. Normalized, deduplicated `CREATE [UNIQUE] INDEX IF NOT EXISTS ...`
3. Upgraded `tests/cf-pages.test.ts` mock D1 so `CREATE [UNIQUE] INDEX` returns `400 / 7500: no such column: ...` if executed before `ALTER TABLE`, and asserted `createShortIdIdx > alterShortIdIdx`.

## Note on Harmless `wrangler.toml` Beta Notice
The Cloudflare Pages notice (`Did you mean to use wrangler.toml to configure Pages? ... Skipping file and continuing.`) is informational only because `wrangler.toml` configures Cloudflare Workers while `npm run build:pages` builds Cloudflare Pages separately. It was left untouched intentionally.
