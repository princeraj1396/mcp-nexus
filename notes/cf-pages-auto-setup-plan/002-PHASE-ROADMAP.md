# 002 — A–Z Step-by-Step Cloudflare Pages & Auto-Setup Roadmap (`mcp-nexus`)

- **Baseline Reference:** `BASELINE-03` (`notes/BASELINE/03_CONTROL_PANEL_BASELINE_FREEZE.md`)
- **Source Audit:** `notes/cf-pages-auto-setup-plan/001-FORENSIC-GAP-AUDIT.md`
- **Architecture Contract:** `notes/cf-pages-auto-setup-plan/006-CLOUDFLARE-PAGES-API-AND-CONTRACT.md`
- **Total Phases:** `5` (`CFP-Phase-01` through `CFP-Phase-05`)
- **Execution Policy:** Strict sequential execution (`1` phase per user approval). Never modify files outside the active phase's **Scope Lock**. Run `npm run build && npm run lint && npm test` before marking any phase `COMPLETED`.

---

## Roadmap Overview

| Phase | Title | Audit Findings | Status |
| --- | --- | --- | --- |
| **CFP-Phase-01** | Durable D1 Admin Auth (`admin_config`) for Stateless Edge | `CFP-F01` | `COMPLETED` |
| **CFP-Phase-02** | Cloudflare Pages Functions Adapter & Static Asset Isolation | `CFP-F02`, `CFP-F03` | `COMPLETED` |
| **CFP-Phase-03** | Idempotent D1/R2 Provisioner & Non-Destructive Secret Sync | `CFP-F04`, `CFP-F05`, `CFP-F06` | `COMPLETED` |
| **CFP-Phase-04** | Non-Breaking Pages Build Scripts & Env Configuration | `CFP-F07` | `COMPLETED` |
| **CFP-Phase-05** | Pages/Provisioner Tests, Full Docs Sync & `BASELINE-04` Freeze | `CFP-F08` | `COMPLETED` |

---

## CFP-Phase-01: Durable D1 Admin Auth (`admin_config`) for Stateless Edge
- **Objective:** Persist first-run admin credentials (`ADMIN_PASSWORD` not set + `ALLOW_ADMIN_SETUP=true`) inside D1 (`admin_config` singleton table) instead of only in ephemeral isolate RAM, while keeping `ADMIN_PASSWORD` env-var precedence and Node.js behavior 100% identical.
- **Audit ID:** `CFP-F01`
- **EXACT SCOPE LOCK:**
  - **Allowed Code Files:** `schema.sql`, `src/types.ts`, `src/storage/d1.ts`, `src/admin/auth.ts`, `server.ts` (`createInMemoryD1` `admin_config` query support only)
  - **Allowed Doc/Log Files:** `notes/cf-pages-auto-setup-plan/*`, `project/**`
  - **Strictly Untouched:** `src/index.ts`, `src/server.ts`, `src/proxy/*`, `src/storage/r2.ts`, `src/utils/crypto.ts`, `src/admin/routes.ts`, `src/admin/ui.ts`, `package.json`, `wrangler.toml`, `tests/**`, `docs/**`
- **Implementation Steps:**
  1. Add `admin_config` table (`id INTEGER PRIMARY KEY CHECK (id = 1)`, `username TEXT NOT NULL`, `password_hash TEXT NOT NULL`, `created_at`, `updated_at`) to `schema.sql`.
  2. Add `AdminConfigRecord` interface to `src/types.ts`.
  3. Add `getAdminConfig(db)` and `saveAdminConfigIfEmpty(db, username, passwordHash)` (race-safe singleton `INSERT ... ON CONFLICT DO NOTHING` or checked insert) in `src/storage/d1.ts`, returning gracefully (`null`) if `admin_config` table does not yet exist on an unmigrated mock DB.
  4. Mirror `admin_config` SQL handling in `createInMemoryD1()` inside `server.ts` (and optional `LocalSnapshotState` backward compatibility).
  5. Update `src/admin/auth.ts` so `getConfiguredAdminCredentials(env)` remains priority #1 for `env.ADMIN_PASSWORD`, checks `getAdminConfig(env.DB)` cleanly, falls back to `claimedCredentials` Map if `DB` is unavailable, and `handleAdminSetup` persists to D1 (`saveAdminConfigIfEmpty`) so first-run setup survives isolate restarts across Cloudflare Pages & Workers!
- **Verification:** `npm run build && npm run lint && npm test` (`61/61` tests passing without touching `tests/`).

---

## CFP-Phase-02: Cloudflare Pages Functions Adapter & Static Asset Isolation
- **Objective:** Expose the existing Hono `app` (`src/index.ts`) cleanly to Cloudflare Pages Functions via `functions/[[path]].ts` without using any missing Hono v5 adapter subpath, and generate a safe `dist/` build output without `index.html` collision.
- **Audit IDs:** `CFP-F02`, `CFP-F03`
- **EXACT SCOPE LOCK:**
  - **Allowed Code Files:** `functions/[[path]].ts` (new), `scripts/cf-build-pages.mjs` (new), `tsconfig.json`
  - **Allowed Doc/Log Files:** `notes/cf-pages-auto-setup-plan/*`, `project/**`
  - **Strictly Untouched:** `src/**`, `server.ts`, `schema.sql`, `package.json`, `wrangler.toml`, `tests/**`, `docs/**`
- **Implementation Steps:**
  1. Create `functions/[[path]].ts` exporting `onRequest` typed cleanly with a minimal structural `PagesFunctionContext<Env>` interface (no `@cloudflare/workers-types` collision, zero `hono/cloudflare-pages` import) forwarding directly to `app.fetch(context.request, context.env, context)`.
  2. Create `scripts/cf-build-pages.mjs` that creates clean `dist/` containing:
     - `dist/_routes.json`: `{ "version": 1, "include": ["/*"], "exclude": [] }`
     - `dist/.keep`: marker file ensuring `dist/` is never empty, with **zero `dist/index.html`** so `GET /` always reaches Hono!
  3. Update `tsconfig.json` `"include"` to `["src/**/*.ts", "src/**/*.d.ts", "server.ts", "functions/**/*.ts"]`.
- **Verification:** `npm run build && npm run lint && npm test` (`61/61` passing) + dry-run `node scripts/cf-build-pages.mjs` confirming `dist/_routes.json` and absence of `dist/index.html`.

---

## CFP-Phase-03: Idempotent D1/R2 Provisioner & Non-Destructive Secret Sync
- **Objective:** Implement the zero-dependency auto-provisioner (`scripts/cf-auto-setup.mjs`) driven by `CLOUDFLARE_API_TOKEN` + `CLOUDFLARE_ACCOUNT_ID` that creates D1 & R2 **once**, applies `schema.sql` + safe missing-column migrations idempotently, binds resources + missing secrets to the Cloudflare Pages project **without ever overwriting existing resources or credentials**, and generates git-ignored `wrangler.pages.toml`.
- **Audit IDs:** `CFP-F04`, `CFP-F05`, `CFP-F06`
- **EXACT SCOPE LOCK:**
  - **Allowed Code Files:** `scripts/cf-auto-setup.mjs` (new), `.gitignore`
  - **Allowed Doc/Log Files:** `notes/cf-pages-auto-setup-plan/*`, `project/**`
  - **Strictly Untouched:** `src/**`, `server.ts`, `schema.sql`, `functions/**`, `wrangler.toml`, `package.json`, `tests/**`, `docs/**`
- **Implementation Steps:**
  1. Export pure, testable helper functions + CLI main entry in `scripts/cf-auto-setup.mjs`:
     - **Guard:** Skip cleanly (exit `0`) if `CLOUDFLARE_API_TOKEN` or `CLOUDFLARE_ACCOUNT_ID` is absent.
     - **D1 Get-or-Create:** Query `GET /accounts/{id}/d1/database?name=<dbName>`; reuse `uuid` if matched, else `POST /accounts/{id}/d1/database` once.
     - **Idempotent Schema & Upgrade:** Split `schema.sql` into safe statements, run against `/d1/database/{uuid}/query`, inspect `PRAGMA table_info(mcp_servers)`, and issue `ALTER TABLE ADD COLUMN` only for any missing columns.
     - **R2 Get-or-Create:** `GET /accounts/{id}/r2/buckets/<bucketName>`; reuse on `200`, `PUT` create once on `404` (treat `409` owned conflict cleanly or report helpful error if globally taken).
     - **Pages Project Bindings & Secret Preservation:** Fetch `GET /accounts/{id}/pages/projects/<project>` (creating project if absent when allowed, or reporting exact instruction if missing/permission denied). Merge `d1_databases.DB` & `r2_buckets.STORAGE` and **only missing** `env_vars` (`SECRET_SLUG`, `ENCRYPTION_KEY`, `ADMIN_USERNAME`, `ADMIN_PASSWORD`, `ALLOW_ADMIN_SETUP`) into `production` & `preview` configs as `type: "secret_text"` (never overwriting existing values, never logging secret values!).
     - **Local Build Artifacts:** Write git-ignored `wrangler.pages.toml` with `pages_build_output_dir = "dist"` + resolved `database_id` + `bucket_name` (keeping `wrangler.toml` untouched!).
  2. Add `wrangler.pages.toml` to `.gitignore`.
- **Verification:** `npm run build && npm run lint && npm test` (`61/61` passing) + dry-run `node scripts/cf-auto-setup.mjs` (without CF env vars -> skips cleanly with exit `0`).

---

## CFP-Phase-04: Non-Breaking Pages Build Scripts & Env Configuration
- **Objective:** Expose clean npm scripts (`cf:setup`, `build:pages`, `deploy:pages`) in `package.json` without changing existing `dev`, `start`, `build`, `lint`, `typecheck`, or `test` behavior, and document all Cloudflare env bindings cleanly.
- **Audit ID:** `CFP-F07`
- **EXACT SCOPE LOCK:**
  - **Allowed Code Files:** `package.json`, `.env.example`, `.dev.vars.example`
  - **Allowed Doc/Log Files:** `notes/cf-pages-auto-setup-plan/*`, `project/**`
  - **Strictly Untouched:** `src/**`, `server.ts`, `schema.sql`, `functions/**`, `scripts/**`, `wrangler.toml`, `tests/**`, `docs/**`
- **Implementation Steps:**
  1. Add `"cf:setup"`, `"build:pages"`, and `"deploy:pages"` scripts to `package.json` (`build:pages`: `"node scripts/cf-auto-setup.mjs && node scripts/cf-build-pages.mjs && tsc --noEmit"`), keeping `"build": "tsc --noEmit"` and CI scripts intact.
  2. Document `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`, optional `CF_PAGES_PROJECT`, `CF_D1_DATABASE_NAME`, `CF_R2_BUCKET_NAME`, and `ALLOW_ADMIN_SETUP` in `.env.example` and `.dev.vars.example` (zero real secrets).
- **Verification:** `npm run build && npm run lint && npm run build:pages && npm test` (`61/61` passing).

---

## CFP-Phase-05: Pages/Provisioner Tests, Full Docs Sync & `BASELINE-04` Freeze
- **Objective:** Add full automated tests for `functions/[[path]].ts`, D1 `admin_config` cross-isolate durability, and `scripts/cf-auto-setup.mjs` idempotency (first-run create vs rebuild reuse + zero secret overwrite), sync `README.md`, `docs/`, `project/`, and freeze `BASELINE-04`.
- **Audit ID:** `CFP-F08`
- **EXACT SCOPE LOCK:**
  - **Allowed Code Files:** `tests/cf-pages.test.ts` (new), `tests/admin.test.ts` (if `admin_config` mock helper needed)
  - **Allowed Doc/Log Files:** `README.md`, `docs/**`, `project/**`, `notes/**`
  - **Strictly Untouched:** `src/**`, `server.ts`, `functions/**`, `scripts/**`, `package.json`, `wrangler.toml`, `schema.sql`
- **Implementation Steps:**
  1. Create `tests/cf-pages.test.ts` covering:
     - Pages `onRequest` handling `/health`, `/admin`, `/` browser redirect vs API `404`, and `/:secret/mcp`.
     - D1 `admin_config` persistence across simulated cold isolate restarts & `409` duplicate setup protection.
     - `cf-auto-setup.mjs`: skip when env vars unset; Build #1 creates D1 + applies schema + creates R2 + binds missing secrets (`secret_text`); Build #2 reuses same D1 & R2 (`0` create calls) and **preserves** existing `SECRET_SLUG` / `ENCRYPTION_KEY` / `ADMIN_PASSWORD`.
     - `cf-build-pages.mjs`: generates `dist/_routes.json` and guarantees `dist/index.html` does NOT exist.
  2. Sync `README.md`, `docs/` (`getting-started/deployment.md`, `getting-started/first-time-setup.md`, `settings/worker-configuration.md`, `help/faq.md`, `help/troubleshooting.md`), `project/` (`01`–`04`, `logs/`, `modules/`, `MANIFEST.md`), and freeze `BASELINE-04` in `notes/BASELINE/04_CF_PAGES_AUTO_SETUP_BASELINE_FREEZE.md`.
- **Verification:** `npm run build && npm run lint && npm run build:pages && npm test` (`100%` pass) + zero Node built-ins in `src/`.
