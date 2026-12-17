# CP-Phase-07 — Regression Tests, Local Persistence & Docs/Project Sync

- **Phase ID:** `CP-Phase-07`
- **Status:** `COMPLETED` (`2026-12-17`)
- **Audit Findings Resolved:** `CP-F08`, `CP-F09`
- **Scope Lock Files Changed:**
  - Code & Config: `server.ts`, `.gitignore`, `.env.example`
  - Tests: `tests/oauth.test.ts` (new), `tests/admin.test.ts` (new), `tests/server.test.ts` (expanded), `tests/index.test.ts` (expanded)
  - Documentation & Logs: `README.md`, `project/**`, `docs/**`, `notes/BASELINE/03_CONTROL_PANEL_BASELINE_FREEZE.md`, `notes/BASELINE/MANIFEST.md`, `notes/control-panel-plan/{002,003,005}.md`
  - Untouched by Scope Lock: `src/**` (zero modifications)

---

## Summary of Changes

1. **Optional Atomic Local Snapshot Persistence (`server.ts`, `.gitignore`, `.env.example`):**
   - Added `initPersistence(dataFilePath)` in `server.ts` activated via `MCP_NEXUS_DATA_FILE` (ignoring unset, `"none"`, or `":memory:"`).
   - Loads valid `LocalSnapshotState` (`version: 1`, `nextServerId`, `nextLogId`, `servers`, `logs`, `r2`) at boot and chains sequential writes using temp files (`<path>.<uuid>.tmp`) + `rename` with directory mode `0o700` and file mode `0o600`.
   - Emits a startup warning if `MCP_NEXUS_DATA_FILE` is set without a static `ENCRYPTION_KEY`, because persisted AES-GCM ciphertexts require the same key across restarts.
   - Ignored `.data/` in `.gitignore` and documented `# MCP_NEXUS_DATA_FILE=.data/mcp-nexus-state.json` in `.env.example`.

2. **Automated Regression Test Suite (`tests/`):**
   - `tests/oauth.test.ts` (`5` tests): validates PKCE `S256` challenge determinism, SSRF blocking on OAuth authorize/token URLs, authorize query parameter assembly, authorization code / client-credentials / refresh exchanges with secret redaction, and `resolveServerAuthHeader` (`none`, `bearer`, valid `oauth2`, pre-expiry auto-refresh write-back to D1, missing consent).
   - `tests/admin.test.ts` (`3` tests): validates `/admin` CSP and secret-free HTML + browser `/` redirect vs API `404`; first-run setup + login + CSRF Origin `403` + brute-force `429 Retry-After` + logout; authenticated server CRUD + `group`/`authType`/`q` filters + SSRF rejection + PKCE `/oauth/start` + one-time `/api/oauth/callback` + state replay rejection (`400`) + live connection test + logs + R2 chunk read + delete.
   - `tests/server.test.ts` (`5` tests): updated in-memory D1 mock for multi-column SQL and added end-to-end tests for `edit_mcp` rename/group move, `list_mcps({ group })` filtering, and OAuth-backed `call_tool` error redaction.
   - `tests/index.test.ts` (`6` tests): added route coverage for `/admin` security headers/CSP and browser `GET /` `302` redirect.

3. **Full Documentation & Baseline Synchronization:**
   - Updated `README.md`, `project/01`–`04`, and `docs/` (including `docs/guides/control-panel-and-oauth.md`, `docs/ARCHITECTURE.md`, and all folder `MANIFEST.md` indexes).
   - Froze `BASELINE-03` in `notes/BASELINE/03_CONTROL_PANEL_BASELINE_FREEZE.md`.

---

## Verification Proof

- `npm run build` (`vite build`): **PASS** (`0` errors)
- `npm run lint` (`tsc --noEmit`): **PASS** (`0` errors)
- `npm test` (`vitest run`): **PASS** (`8 / 8` test files, `61 / 61` tests passed)
- Zero Node.js built-ins inside `src/`: **PASS**
