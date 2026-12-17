# 005 — Actual Implementation Status Tracker (`mcp-nexus` Cloudflare Pages + Auto-Setup)

- **Baseline Reference:** `BASELINE-03` (`notes/BASELINE/03_CONTROL_PANEL_BASELINE_FREEZE.md`)
- **Last Updated:** `2026-12-17`

---

## 1. Currently Working Features (Verified at `BASELINE-03`)

| Feature / Capability | Implementation Path | Verification Status |
| --- | --- | --- |
| Node.js HTTP Server (`0.0.0.0:3000`) with optional atomic local persistence (`MCP_NEXUS_DATA_FILE`) | `server.ts:40-106, 559-644` | Verified live & tested |
| Public `/health`, CSP-hardened `/admin` Control Panel, browser `/` -> `/admin` (`302`), stealth `404` | `src/index.ts:49-67`, `src/admin/ui.ts` | Verified live & tested (`tests/index.test.ts`, `tests/admin.test.ts`, Playwright) |
| Constant-time secret gateway `/:secret/mcp` & `/:secret/sse` with `1 MiB` guard & global security headers | `src/index.ts:19-39, 90-165` | Verified live & tested (`tests/index.test.ts`) |
| 6 Master MCP Meta-Tools (`connect_mcp`, `edit_mcp`, `list_mcps`, `call_tool`, `disconnect_mcp`, `read_r2_output`) | `src/server.ts` | Tested (`tests/server.test.ts`) |
| Admin Auth (Constant-time `ADMIN_PASSWORD`, HMAC-SHA256 `HttpOnly` cookie, PBKDF2 setup, rate limit, CSRF Origin) | `src/admin/auth.ts`, `src/utils/crypto.ts` | Tested (`tests/admin.test.ts`) |
| Admin REST API (`/api/admin/*` + `/api/oauth/callback`) for CRUD, groups, live probes, logs, R2 inspection | `src/admin/routes.ts` | Tested (`tests/admin.test.ts`) |
| Multi-Auth Proxy Engine (`none`, `bearer`, `oauth2` PKCE `S256` + `client_credentials` + auto-refresh) & SSRF guard | `src/proxy/oauth.ts`, `src/proxy/transport.ts`, `src/proxy/client.ts` | Tested (`tests/oauth.test.ts`, `tests/transport.test.ts`) |
| D1 `mcp_servers` / `execution_logs` / `oauth_states` + R2 offloading (`>15,000` chars, `10 MiB` cap) | `schema.sql`, `src/storage/d1.ts`, `src/storage/r2.ts` | Tested (`tests/d1.test.ts`, `tests/r2.test.ts`) |
| TypeScript check & full Vitest suite (`61 / 61` tests across `8` files) | `package.json`, `tests/*.test.ts` | Passing (`0` build/lint errors, `61/61` tests) |

---

## 2. Working Features Added After Each Phase (`CFP-Phase-01` – `CFP-Phase-05`)

- **Baseline (`BASELINE-03`):** Complete Control Panel + Multi-Auth MCP Gateway running on Node.js (`0.0.0.0:3000`) and ready for Cloudflare Workers (`wrangler.toml`), with manual D1/R2 placeholder setup and RAM-only `claimedCredentials`.
- **After `CFP-Phase-01` (`COMPLETED`):**
  - Added singleton `admin_config` table (`schema.sql`), `AdminConfigRecord` (`src/types.ts`), `getAdminConfig` + `saveAdminConfigIfEmpty` (`src/storage/d1.ts`), and `createInMemoryD1` support (`server.ts`).
  - Updated `src/admin/auth.ts` (`handleAdminSession`, `handleAdminSetup`, `handleAdminLogin`) to read/write D1-backed setup credentials across stateless Cloudflare isolates while preserving `ADMIN_PASSWORD` env precedence.
- **After `CFP-Phase-02` (`COMPLETED`):**
  - Created `functions/[[path]].ts` forwarding all Cloudflare Pages requests cleanly to `app.fetch` without any missing Hono v5 adapter dependency.
  - Created `scripts/cf-build-pages.mjs` (`buildPagesOutput`) emitting `dist/_routes.json` and `dist/.keep` without `dist/index.html`, and included `functions/**/*.ts` in `tsconfig.json`.
- **After `CFP-Phase-03` (`COMPLETED`):**
  - Created `scripts/cf-auto-setup.mjs` (`runCloudflareAutoSetup`, `splitSqlStatements`) performing idempotent D1 & R2 get-or-create, `schema.sql` + missing-column upgrades, non-overwriting Pages `DB`/`STORAGE`/`secret_text` sync, and git-ignored `wrangler.pages.toml` generation (with safe silent skip when Cloudflare vars are unset).
  - Updated `.gitignore` to ignore `wrangler.pages.toml`.
- **After `CFP-Phase-04` (`COMPLETED`):**
  - Added `"cf:setup"`, `"build:pages"`, and `"deploy:pages"` scripts in `package.json` while keeping existing `"build"`, `"dev"`, `"start"`, `"lint"`, `"typecheck"`, and `"test"` untouched.
  - Updated `.env.example` and `.dev.vars.example` with `ALLOW_ADMIN_SETUP` and Cloudflare Pages auto-provisioning variables (`CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`, `CF_PAGES_PROJECT`, `CF_D1_DATABASE_NAME`, `CF_R2_BUCKET_NAME`).
- **After `CFP-Phase-05` (`COMPLETED`):**
  - Added `tests/cf-pages.test.ts` (`5` tests; total suite `9` files, `66 / 66` tests) validating `functions/[[path]].ts`, simulated isolate cold-start D1 `admin_config` persistence, `dist/_routes.json` / no-`index.html`, Build #1 D1/R2/`secret_text` creation, Rebuild #2 zero-overwrite reuse, and missing-column D1 upgrades.
  - Synchronized `README.md`, `docs/`, `project/`, and froze `BASELINE-04` (`notes/BASELINE/04_CF_PAGES_AUTO_SETUP_BASELINE_FREEZE.md`).

---

## 3. Not Yet Implemented / Pending Features

1. **Durable D1 Admin Credentials for Serverless Edge (`CFP-Phase-01` — COMPLETED):** `admin_config` D1 table and `src/admin/auth.ts` D1 persistence are active so first-run `/admin` setup survives Cloudflare Pages/Workers cold starts.
2. **Cloudflare Pages Functions Adapter & Collision-Free `dist/` (`CFP-Phase-02` — COMPLETED):** `functions/[[path]].ts` calling `app.fetch` directly + `scripts/cf-build-pages.mjs` producing `dist/_routes.json` without `index.html` are live.
3. **One-Time Idempotent D1/R2 Creation & Secret-Preserving Sync (`CFP-Phase-03` — COMPLETED):** `scripts/cf-auto-setup.mjs` triggered by `CLOUDFLARE_API_TOKEN` + `CLOUDFLARE_ACCOUNT_ID` is implemented for create-once/reuse-forever D1, R2, schema, bindings, secrets (`type: "secret_text"`), and git-ignored `wrangler.pages.toml`.
4. **Pages Build Scripts & Env Guide (`CFP-Phase-04` — COMPLETED):** `cf:setup`, `build:pages`, `deploy:pages` in `package.json` and documented Cloudflare vars in `.env.example` / `.dev.vars.example` are live.
5. **Automated Pages/Provisioner Tests & `BASELINE-04` (`CFP-Phase-05` — COMPLETED):** `tests/cf-pages.test.ts` (`66/66` tests passing) + complete `README.md` / `docs/` / `project/` sync + `BASELINE-04` freeze complete (`0 / 5` remaining).
