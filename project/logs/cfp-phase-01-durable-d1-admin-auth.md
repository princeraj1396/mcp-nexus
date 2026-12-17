# CFP-Phase-01 — Durable D1 Admin Auth (`admin_config`) Implementation Log

- **Phase ID:** `CFP-Phase-01`
- **Status:** `COMPLETED` (`2026-12-17`)
- **Audit Finding Resolved:** `CFP-F01`
- **Scope Lock Files Changed:**
  - `schema.sql` (`admin_config` singleton table)
  - `src/types.ts` (`AdminConfigRecord`)
  - `src/storage/d1.ts` (`getAdminConfig`, `saveAdminConfigIfEmpty`)
  - `src/admin/auth.ts` (`getConfiguredAdminCredentials`, `handleAdminSession`, `handleAdminSetup`, `handleAdminLogin`)
  - `server.ts` (`createInMemoryD1` `admin_config` SQL support only)
  - `notes/cf-pages-auto-setup-plan/*`, `project/logs/*`, `project/modules/*`
- **Strictly Untouched:** `src/index.ts`, `src/server.ts`, `src/proxy/*`, `src/storage/r2.ts`, `src/utils/crypto.ts`, `src/admin/{routes,ui}.ts`, `package.json`, `wrangler.toml`, `tests/**`, `docs/**`

---

## Summary of Changes

1. **Singleton `admin_config` Schema (`schema.sql` & `src/types.ts`):**
   - Added `CREATE TABLE IF NOT EXISTS admin_config (id INTEGER PRIMARY KEY CHECK (id = 1), username TEXT NOT NULL, password_hash TEXT NOT NULL, created_at TEXT, updated_at TEXT)` and `AdminConfigRecord` interface.
2. **Race-Safe D1 Queries (`src/storage/d1.ts` & `server.ts`):**
   - Added `getAdminConfig(db)` with graceful fallback (`null` on missing table/row).
   - Added `saveAdminConfigIfEmpty(db, username, passwordHash)` returning `"created" | "exists" | "unavailable"` using `ON CONFLICT (id) DO NOTHING`.
   - Mirrored `INSERT INTO admin_config` and `FROM admin_config` queries inside `createInMemoryD1()` in `server.ts`.
3. **Stateless Edge Admin Auth (`src/admin/auth.ts`):**
   - Kept `env.ADMIN_PASSWORD` as priority #1 (`mode: "env"`).
   - Checked `getAdminConfig(env.DB)` before falling back to in-memory `claimedCredentials`, and persisted setup accounts via `saveAdminConfigIfEmpty(c.env.DB, ...)` returning `409` on concurrent/duplicate setup races.

---

## Verification Proof

- `compile_applet`: PASS (`0` errors)
- `lint_applet` (`tsc --noEmit`): PASS (`0` errors)
- `npm test`: PASS (`8 / 8` files, `61 / 61` tests passed)
- `ZERO_NODE_BUILTINS_IN_SRC`: PASS
