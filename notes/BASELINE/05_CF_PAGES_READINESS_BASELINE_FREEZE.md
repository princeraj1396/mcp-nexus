# BASELINE-05 — Cloudflare Pages Readiness Baseline Freeze (`mcp-nexus`)

- **Baseline ID:** `BASELINE-05`
- **Freeze Timestamp:** `2026-12-17`
- **Status:** **ACTIVE CANONICAL BASELINE (Supersedes `BASELINE-04`)**
- **Initiative Completed:** `PFR-Phase-01` through `PFR-Phase-03` (`3 / 3` remediation phases completed)

---

## 1. Frozen Fixes & Parity Guarantees (Over `BASELINE-04`)

1. **Cloudflare Pages Deploy & Auto-Setup Hardening (`PFR-Phase-01`):**
   - `package.json`: added `"wrangler": "^4.175.0"` in `devDependencies`; updated `"deploy:pages"` to `"npm run build:pages && node scripts/cf-deploy-pages.mjs"`, removing the Wrangler-forbidden `--config wrangler.pages.toml` flag.
   - `scripts/cf-deploy-pages.mjs`: exports `buildPagesDeployArgs()` and `runPagesDeploy()`, resolving project names (`CF_PAGES_PROJECT` -> `.pages.dev` URL -> `wrangler.toml` `name` -> `"mcp-nexus"`) and executing `wrangler pages deploy` with `shell: false`.
   - `scripts/cf-auto-setup.mjs`: fixes `inferProjectNameFromUrl()` for 4-label preview URLs (`https://<hash>.<project>.pages.dev`), paginates `GET /d1/database` across `result_info.total_pages`, sets `compatibility_date: "2025-03-01"` (when unset) and merges `"nodejs_compat"` non-destructively into `compatibility_flags`, and prevents mismatched cross-environment `ENCRYPTION_KEY` splits when `production` & `preview` share a D1 UUID.
2. **Runtime Binding Safety & Node Snapshot `adminConfig` Parity (`PFR-Phase-02`):**
   - `src/admin/routes.ts`: returns clear `503` JSON (`UNBOUND_D1` / `UNBOUND_R2`) on Control API endpoints and `503` CSP-locked HTML on `/api/oauth/callback` if `DB` or `STORAGE` bindings are missing during Build #1 before Retry deployment.
   - `src/server.ts`: guards `env.DB` across all 5 DB-backed MCP tools, guards `env.STORAGE` on R2 offload & `read_r2_output`, and guards `logToolExecution` in `call_tool`'s `catch` branch so unbound bindings return structured `isError: true` MCP errors.
   - `server.ts`: extends `LocalSnapshotState` (`version: 1`) with backward-compatible `adminConfig?: AdminConfigRecord | null` persistence, triggers atomic save on `INSERT INTO admin_config`, exposes `flushPersistence`, and guards `start()` when `process.env.VITEST` is active.
3. **Regression Coverage & Verified Documentation (`PFR-Phase-03`):**
   - `tests/cf-pages.test.ts`: expands to `9` tests covering Pages routing, cold-start D1 auth, Build #1 create vs Rebuild #2 reuse, column upgrades, `.pages.dev` preview URL inference, `--config`-free CLI args, D1 pagination, `nodejs_compat` merge, cross-env `ENCRYPTION_KEY` divergence blocking, unbound `503`/`isError` guards, and `server.ts` `adminConfig` persistence.
   - Synchronized `docs/`, `notes/cf-pages-auto-setup-plan/006-CLOUDFLARE-PAGES-API-AND-CONTRACT.md`, and `project/`.

---

## 2. Verification Baseline At Freeze

- **TypeScript Build (`compile_applet` / `tsc --noEmit`):** PASS (`0` errors)
- **Lint (`npm run lint`):** PASS (`0` errors)
- **Pages Build (`npm run build:pages`):** PASS (`dist/_routes.json` generated without `dist/index.html`, `tsc --noEmit` `0` errors)
- **Test Suite (`npm test`):** PASS (`9 / 9` test files, `70 / 70` tests passed)
  - `tests/crypto.test.ts` (`5`)
  - `tests/d1.test.ts` (`5`)
  - `tests/r2.test.ts` (`4`)
  - `tests/transport.test.ts` (`28`)
  - `tests/index.test.ts` (`6`)
  - `tests/server.test.ts` (`5`)
  - `tests/oauth.test.ts` (`5`)
  - `tests/admin.test.ts` (`3`)
  - `tests/cf-pages.test.ts` (`9`)
- **Zero Node.js Built-ins in `src/` & `functions/`:** Verified (`ZERO_NODE_BUILTINS_OK`).
