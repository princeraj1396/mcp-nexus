# BASELINE-04 — Cloudflare Pages + Auto-Provisioning Baseline Freeze (`mcp-nexus`)

- **Baseline ID:** `BASELINE-04`
- **Freeze Timestamp:** `2026-12-17`
- **Status:** **ACTIVE CANONICAL BASELINE (Supersedes `BASELINE-03`)**
- **Initiative Completed:** `CFP-Phase-01` through `CFP-Phase-05` (`5 / 5` phases completed)

---

## 1. Frozen Architecture Additions (Over `BASELINE-03`)

1. **Durable D1 Admin Auth (`admin_config`):**
   - `schema.sql`: singleton `admin_config (id INTEGER PRIMARY KEY CHECK (id = 1))` storing PBKDF2-SHA256 bootstrapped `/admin` credentials across stateless Cloudflare edge cold starts.
   - `src/storage/d1.ts`: `getAdminConfig(db)` (table-missing tolerant) & race-safe `saveAdminConfigIfEmpty(db, username, passwordHash)`.
   - `src/admin/auth.ts`: preserves `env.ADMIN_PASSWORD` priority #1, checks D1 `admin_config`, and retains `claimedCredentials` Map fallback for legacy mock DBs.
   - `server.ts`: `createInMemoryD1()` mirrors `admin_config` queries cleanly.
2. **Cloudflare Pages Functions Adapter & Static Asset Isolation:**
   - `functions/[[path]].ts`: exports `onRequest(context)` delegating directly to `app.fetch(context.request, context.env, executionCtx)` with zero Node.js built-ins or Hono v5 adapter dependency.
   - `scripts/cf-build-pages.mjs`: generates `dist/_routes.json` (`include: ["/*"]`, `exclude: []`) and `dist/.keep` while removing/forbidding `dist/index.html`.
   - `tsconfig.json`: includes `"functions/**/*.ts"`.
3. **Idempotent Cloudflare Auto-Provisioner (`scripts/cf-auto-setup.mjs`):**
   - Driven by `CLOUDFLARE_API_TOKEN` + `CLOUDFLARE_ACCOUNT_ID`; cleanly skips (`exit 0`) when both are absent and redacts tokens on failures.
   - Creates `mcp-nexus-db` (D1) + applies `schema.sql` + performs additive missing-column upgrades, creates `mcp-nexus-storage` (R2), attaches `DB`/`STORAGE` bindings and only missing `env_vars` (`type: "secret_text"` for secrets) to Pages `production`/`preview` **without overwriting existing credentials or recreating resources on rebuilds**, and writes git-ignored `wrangler.pages.toml` (root `wrangler.toml` untouched).
4. **Non-Breaking Scripts, Documentation & Regression Suite:**
   - `package.json`: added `cf:setup`, `build:pages`, `deploy:pages` without altering existing `dev`, `start`, `build`, `lint`, `typecheck`, or `test`.
   - `tests/cf-pages.test.ts`: automated coverage for `functions/[[path]].ts`, simulated isolate cold-start D1 `admin_config` durability, `cf-build-pages.mjs`, and `cf-auto-setup.mjs` Build #1 create vs Rebuild #2 reuse & secret preservation.
   - Synchronized `README.md`, `docs/`, and `project/`.

---

## 2. Verification Baseline At Freeze

- **TypeScript Build (`compile_applet` / `tsc --noEmit`):** PASS (`0` errors)
- **Lint (`npm run lint`):** PASS (`0` errors)
- **Pages Build (`npm run build:pages`):** PASS (`[cf-auto-setup]` clean skip + `dist/_routes.json` generated without `dist/index.html` + `tsc --noEmit` `0` errors)
- **Test Suite (`npm test`):** PASS (`9 / 9` test files, `66 / 66` tests passed)
  - `tests/crypto.test.ts` (`5`)
  - `tests/d1.test.ts` (`5`)
  - `tests/r2.test.ts` (`4`)
  - `tests/transport.test.ts` (`28`)
  - `tests/index.test.ts` (`6`)
  - `tests/server.test.ts` (`5`)
  - `tests/oauth.test.ts` (`5`)
  - `tests/admin.test.ts` (`3`)
  - `tests/cf-pages.test.ts` (`5`)
- **Zero Node.js Built-ins in `src/` & `functions/`:** Verified via grep (`ZERO_NODE_BUILTINS_IN_EDGE`).
