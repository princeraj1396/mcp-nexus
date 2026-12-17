# PFR-Phase-02 — Runtime Binding Safety & Node Snapshot `adminConfig` Parity

- **Phase ID:** `PFR-Phase-02`
- **Date Completed:** `2026-12-17`
- **Targets Solved:** `BUG-CFP-04`, `BUG-CFP-05`
- **Strict Scope Lock:** Only `src/admin/routes.ts`, `src/server.ts`, and `server.ts` modified in runtime source code.

---

## 1. Summary of Changes

1. **`src/admin/routes.ts` — Unbound D1/R2 HTTP `503` Safety Guards (`BUG-CFP-04`):**
   - Added `UNBOUND_DB_MESSAGE` and `UNBOUND_R2_MESSAGE` constants explaining the initial Cloudflare Pages Build #1 Retry deployment window.
   - Added middleware on `/api/admin/*` immediately after `requireAdminSession` checking `c.req.path !== "/api/admin/r2" && !c.env?.DB`, returning HTTP `503` JSON (`{ error, code: "UNBOUND_D1" }`) instead of throwing `500 TypeError`.
   - Added `!c.env?.STORAGE` guard at entry of `GET /api/admin/r2`, returning HTTP `503` JSON (`{ error, code: "UNBOUND_R2" }`).
   - Added `!c.env?.DB` guard after session verification in `GET /api/oauth/callback`, returning CSP-locked `503` HTML (`Database Binding Unavailable`) instead of crashing.

2. **`src/server.ts` — Unbound D1/R2 MCP Tool Guards & Safe `call_tool` Catch (`BUG-CFP-04`):**
   - Added `requireDbBinding(env)` and `requireStorageBinding(env)` helpers returning structured `Error` messages instead of crashing on `undefined.prepare(...)` or `undefined.put(...)` / `undefined.get(...)`.
   - Applied `requireDbBinding(env)` inside the `try` blocks of `connect_mcp`, `edit_mcp`, `list_mcps`, `call_tool`, and `disconnect_mcp`.
   - Applied `requireStorageBinding(env)` inside `call_tool` when `safeRawText.length > LARGE_OUTPUT_THRESHOLD` and inside `read_r2_output`.
   - Guarded `logToolExecution(env.DB, ...)` in `call_tool`'s `catch` block with `if (env?.DB)` + inner `try/catch` so unbound D1 or logging failures never mask structured `isError: true` MCP tool errors.

3. **`server.ts` — Local Snapshot `adminConfig` Persistence Parity (`BUG-CFP-05`):**
   - Extended `LocalSnapshotState` (`version: 1`) with optional `adminConfig?: AdminConfigRecord | null` (preserving full backward compatibility with earlier v1 snapshots lacking `adminConfig`).
   - Updated `initPersistence()` to validate/load optional `adminConfig`, added `flush()` to `PersistenceCoordinator`, updated `createInMemoryD1()` to restore `adminConfig`, invoke `onMutate?.()` on `INSERT INTO admin_config`, and expose `getAdminConfig()`.
   - Updated `buildNodeEnv()` snapshot builder to persist `adminConfig`, exported test helpers (`initPersistence`, `createInMemoryD1`, `createInMemoryR2`, `buildNodeEnv`), and guarded `start()` behind `!process.env.VITEST`.

---

## 2. Verification Results

- `compile_applet`: PASS (`0` errors)
- `lint_applet` (`tsc --noEmit`): PASS (`0` errors)
- Zero `node:*` built-in check across `src/` & `functions/`: PASS (`ZERO_NODE_BUILTINS_OK`)
- `npm run build:pages`: PASS (`dist/_routes.json` generated, `tsc --noEmit` `0` errors)
- `npm test`: PASS (`9 / 9` suites, `66 / 66` tests)
- Runtime behavioral smoke checks via `VITEST=true npx tsx -e` (`ALL_PHASE2_SMOKE_CHECKS_PASSED`):
  - `GET /api/admin/overview` (no DB) -> `503` `{ code: "UNBOUND_D1" }`
  - `GET /api/admin/r2` (no STORAGE) -> `503` `{ code: "UNBOUND_R2" }`
  - `GET /api/oauth/callback` (no DB) -> `503` HTML (`Database Binding Unavailable`)
  - All 6 MCP meta-tools (`connect_mcp`, `edit_mcp`, `list_mcps`, `call_tool`, `disconnect_mcp`, `read_r2_output`) -> `isError: true` with clear binding hints
  - Node `MCP_NEXUS_DATA_FILE` restart round-trip -> persisted `/api/admin/setup` account (`200` login after restart) + legacy v1 snapshot load (`adminConfig: null`)
