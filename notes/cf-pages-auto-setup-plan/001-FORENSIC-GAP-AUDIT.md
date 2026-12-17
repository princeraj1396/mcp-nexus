# 001 — Forensic Source Code Audit (`mcp-nexus` Cloudflare Pages + Auto-Provisioning)

- **Baseline Matched Against:** `BASELINE-03` (`notes/BASELINE/03_CONTROL_PANEL_BASELINE_FREEZE.md`)
- **Audit Method:** Direct inspection of actual source code (zero assumptions, zero markdown-only audits)
- **Audit Date:** `2026-12-17`
- **Verification Snapshot At Audit:** `npm run build` (`tsc --noEmit`): PASS (`0` errors) | `npm run lint`: PASS (`0` errors) | `npm test`: `8 / 8` files, `61 / 61` PASS

---

## Executive Summary

At `BASELINE-03`, `mcp-nexus` runs cleanly in Node.js (`server.ts`) and exports a Web-Standard Hono app (`src/index.ts`) designed for Cloudflare Workers (`wrangler.toml`). However, auditing the actual repository code exposes **8 concrete gaps (`CFP-F01` through `CFP-F08`)** that prevent **Cloudflare Pages (`functions/`) + automatic one-time D1/R2/secret provisioning during build (`CLOUDFLARE_API_TOKEN` + `CLOUDFLARE_ACCOUNT_ID`)** from working reliably or safely out of the box.

---

## Detailed Forensic Findings & Exact Code Block Proof

### `CFP-F01` — Cloudflare Admin First-Run Credentials Live Only in Isolate RAM (Will Break After Cold Start)
- **Files & Lines:** `src/admin/auth.ts:30-35`, `src/admin/auth.ts:188-216`, `server.ts:620-621`
- **Code Proof (`src/admin/auth.ts:30-35, 203-215`):**
  ```ts
  interface ClaimedAdminCredential {
    username: string;
    passwordHash: string;
  }

  const claimedCredentials = new Map<string, ClaimedAdminCredential>();
  ...
  const claimed = claimedCredentials.get(getBootstrapBucketKey(env));
  if (claimed) {
    return { mode: "claimed", claimed };
  }
  if (env.ALLOW_ADMIN_SETUP === "true") {
    return { mode: "setup_required" };
  }
  return { mode: "unconfigured" };
  ```
- **Why This Is Critical:**
  - In Node.js (`server.ts:620-621`), `ALLOW_ADMIN_SETUP` is set to `"true"` when `ADMIN_PASSWORD` is absent, and `claimedCredentials` lives in a long-running process RAM.
  - On **Cloudflare Pages Functions / Workers**, requests execute across ephemeral edge isolates. A password created via `/api/admin/setup` in RAM vanishes on cold start, forcing repeated setups or locking the user out!
  - Furthermore, if `ALLOW_ADMIN_SETUP` is NOT set and `ADMIN_PASSWORD` is unset, `getConfiguredAdminCredentials` returns `{ mode: "unconfigured" }`, blocking `/admin` login completely.
- **Required Fix & Scope Lock (`CFP-Phase-01`):**
  - Add an `admin_config` table in `schema.sql` + D1 queries (`getAdminConfig`, `saveAdminConfigIfEmpty`) in `src/storage/d1.ts` (mirrored in `server.ts` `createInMemoryD1`), and read/write `admin_config` from `src/admin/auth.ts` (keeping `ADMIN_PASSWORD` env-var priority unchanged and `claimedCredentials` only as fallback).

---

### `CFP-F02` — Missing Cloudflare Pages Functions Adapter + Hono v5 Subpath Trap
- **Files & Lines:** `package.json:16`, `node_modules/hono/package.json:39-320`, `src/index.ts:185`, `tsconfig.json:12`
- **Code Proof (`package.json:16` & `src/index.ts:185`):**
  ```json
  // package.json:16
  "hono": "^5.0.3"
  ```
  ```ts
  // src/index.ts:185
  export default app;
  ```
  ```json
  // tsconfig.json:12
  "include": ["src/**/*.ts", "src/**/*.d.ts", "server.ts"]
  ```
- **Why This Is Critical:**
  - No `functions/` directory exists yet (`list_dir /` confirms only `src/`, `server.ts`, `tests/`, `docs/`, `project/`, `notes/`).
  - Crucially, inspection of `node_modules/hono/package.json:39-320` proves **Hono v5.0.3 does NOT export `hono/cloudflare-pages`**! Any adapter assuming `import { handle } from "hono/cloudflare-pages"` would fail build/typecheck immediately.
  - Because `src/index.ts` exports a Web-Standard Hono `app`, `functions/[[path]].ts` can delegate directly via `app.fetch(context.request, context.env, context)` with zero external adapter dependency.
- **Required Fix & Scope Lock (`CFP-Phase-02`):**
  - Add `functions/[[path]].ts` (~10 lines) invoking `app.fetch` directly, and include `functions/**/*.ts` cleanly in `tsconfig.json` without causing Node/DOM/Worker type clashes.

---

### `CFP-F03` — Pages Static Root Collision Risk (`dist/index.html` Would Break `/` -> `/admin` Redirect & Stealth `404`)
- **Files & Lines:** `src/index.ts:55-67`, `package.json:8`
- **Code Proof (`src/index.ts:55-67`):**
  ```ts
  app.get("/admin", (c) => {
    c.header("Content-Security-Policy", ADMIN_PANEL_CSP);
    return c.html(renderAdminPanelHtml());
  });

  app.get("/", (c) => {
    const accept = c.req.header("accept") ?? "";
    if (accept.includes("text/html")) {
      return c.redirect("/admin", 302);
    }
    return c.json({ error: "Not found" }, 404);
  });
  ```
- **Why This Is Critical:**
  - Cloudflare Pages requires a `pages_build_output_dir` (e.g., `dist/`). If `dist/` contains an `index.html`, Cloudflare Pages serves that static file on `GET /` **before** invoking `functions/[[path]].ts`, silently breaking both the browser `/ -> /admin` redirect and the stealth JSON `404` for API scanners.
  - Also, `package.json:8` (`"build": "tsc --noEmit"`) generates no `dist/` directory at all (`tsconfig.json:9` has `"noEmit": true`).
- **Required Fix & Scope Lock (`CFP-Phase-02`):**
  - Add `scripts/cf-build-pages.mjs` to generate `dist/` containing `_routes.json` (`{ "version": 1, "include": ["/*"], "exclude": [] }`) and a `.keep` file — explicitly **no `index.html`** — so 100% of HTTP requests route through `functions/[[path]].ts` into `src/index.ts`.

---

### `CFP-F04` — Hardcoded `wrangler.toml` Placeholder & Worker vs Pages Config Conflict
- **Files & Lines:** `wrangler.toml:1-20`
- **Code Proof (`wrangler.toml:3, 10-19`):**
  ```toml
  main = "src/index.ts"
  ...
  [[d1_databases]]
  binding = "DB"
  database_name = "mcp-nexus-db"
  database_id = "PLACEHOLDER_D1_DATABASE_ID"

  [[r2_buckets]]
  binding = "STORAGE"
  bucket_name = "mcp-nexus-storage"
  ```
- **Why This Is Critical:**
  - `database_id` is still `"PLACEHOLDER_D1_DATABASE_ID"`. Deploying with this fails immediately.
  - Wrangler forbids putting both `main = "src/index.ts"` (Cloudflare Workers) and `pages_build_output_dir = "dist"` (Cloudflare Pages) in the same `wrangler.toml`. Simply rewriting `wrangler.toml` for Pages would break traditional Workers deployment.
- **Required Fix & Scope Lock (`CFP-Phase-03` & `CFP-Phase-04`):**
  - Keep root `wrangler.toml` intact for Cloudflare Workers (`main = "src/index.ts"`), and emit git-ignored `wrangler.pages.toml` (with `pages_build_output_dir = "dist"` and resolved real `database_id` / `bucket_name`) during Pages setup/build.

---

### `CFP-F05` — Zero Automated D1/R2 Provisioning or Idempotent Schema Migration During Build
- **Files & Lines:** `package.json:6-11`, `schema.sql:1-52`, `src/storage/d1.ts:95-180`
- **Code Proof (`schema.sql:3-19` & `package.json:8`):**
  ```sql
  -- schema.sql:3-19
  CREATE TABLE IF NOT EXISTS mcp_servers (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    alias TEXT UNIQUE NOT NULL,
    group_name TEXT NOT NULL DEFAULT 'General',
    ...
  ```
  ```json
  // package.json:8
  "build": "tsc --noEmit",
  ```
- **Why This Is Critical:**
  - Currently a user must manually run `wrangler d1 create`, manually paste `database_id`, manually run `wrangler d1 execute --file=schema.sql`, and manually run `wrangler r2 bucket create`.
  - Furthermore, if an older `mcp_servers` table already exists in D1 (pre-`CP-Phase-01`), `CREATE TABLE IF NOT EXISTS` does not add new columns (`group_name`, `description`, `auth_type`, `encrypted_oauth_config`, `encrypted_oauth_tokens`, `oauth_expires_at`).
- **Required Fix & Scope Lock (`CFP-Phase-03`):**
  - Build `scripts/cf-auto-setup.mjs` using Node 22 native `fetch` against Cloudflare API v4:
    - **Idempotent D1:** Query `GET /accounts/{id}/d1/database?name=<name>` -> reuse existing `uuid` or `POST` create once if missing.
    - **Idempotent Schema:** Apply `schema.sql` (`IF NOT EXISTS`), then query `PRAGMA table_info(mcp_servers)` and run `ALTER TABLE` only for any missing columns.
    - **Idempotent R2:** Check `GET /accounts/{id}/r2/buckets/<name>` -> reuse on `200`, `PUT` create once on `404`.
  - **Guard:** If `CLOUDFLARE_API_TOKEN` or `CLOUDFLARE_ACCOUNT_ID` is absent, skip cleanly with exit `0` so local dev and CI (`.gitea/workflows/ci.yml`) never break.

---

### `CFP-F06` — Secret Regeneration Hazard & Unbound First-Time Pages Secrets (`SECRET_SLUG`, `ENCRYPTION_KEY`, `ADMIN_PASSWORD`)
- **Files & Lines:** `src/index.ts:96-98`, `src/utils/crypto.ts:32-45`, `src/admin/auth.ts:147-153`
- **Code Proof (`src/index.ts:96-98`):**
  ```ts
  const configuredSecret = c.env.SECRET_SLUG;
  if (!configuredSecret || configuredSecret.trim().length === 0) {
    return c.json({ error: "Server misconfigured" }, 500);
  }
  ```
- **Why This Is Critical:**
  - `src/utils/crypto.ts` encrypts all remote `auth_header` and OAuth token bundles with `ENCRYPTION_KEY`, and signs admin cookies with `ENCRYPTION_KEY` (`src/admin/auth.ts:148`).
  - If a rebuild regenerated `ENCRYPTION_KEY` or `SECRET_SLUG`, **every previously saved remote MCP credential and OAuth token in D1 would become permanently unreadable**, and existing AI agent URLs (`/:secret/mcp`) would break!
- **Required Fix & Scope Lock (`CFP-Phase-03`):**
  - Read existing Cloudflare Pages project `deployment_configs.{production,preview}` first via `GET /accounts/{id}/pages/projects/{project}`.
  - **Strict Non-Overwrite Policy:** Any existing `env_vars` key (`SECRET_SLUG`, `ENCRYPTION_KEY`, `ADMIN_USERNAME`, `ADMIN_PASSWORD`, `ALLOW_ADMIN_SETUP`) or existing `d1_databases`/`r2_buckets` binding MUST remain untouched.
  - Only when missing: bind `DB` + `STORAGE`, generate `SECRET_SLUG` & `ENCRYPTION_KEY` once via `crypto.randomBytes`, preserve user-provided `ADMIN_PASSWORD` (or set `ALLOW_ADMIN_SETUP="true"` so user claims password cleanly via `/admin` -> D1 `admin_config` from `CFP-Phase-01`), and save secrets via Cloudflare `type: "secret_text"` (never printed in logs!).

---

### `CFP-F07` — Missing Separate Pages Build/Deploy Entry Scripts & Env Documentation
- **Files & Lines:** `package.json:5-12`, `.env.example:1-8`, `.dev.vars.example:1-4`, `.gitignore:1-13`
- **Code Proof (`.env.example:1-8`):**
  ```dotenv
  SECRET_SLUG=replace-with-your-secret-slug
  ENCRYPTION_KEY=replace-with-your-32-byte-encryption-key
  ADMIN_USERNAME=admin
  ADMIN_PASSWORD=replace-with-strong-admin-password
  # MCP_NEXUS_DATA_FILE=.data/mcp-nexus-state.json
  ```
- **Why This Is Critical:**
  - Replacing `"build"` carelessly or installing heavy dependencies globally could slow or break AI Studio / Node / `.gitea/workflows/ci.yml` (`npm run typecheck && npm test`).
  - Users need `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`, optional `CF_PAGES_PROJECT`, `CF_D1_DATABASE_NAME`, `CF_R2_BUCKET_NAME`, and `ALLOW_ADMIN_SETUP` clearly documented, and `wrangler.pages.toml` git-ignored.
- **Required Fix & Scope Lock (`CFP-Phase-03` & `CFP-Phase-04`):**
  - Keep existing `dev`, `start`, `build` (`tsc --noEmit`), `lint`, `typecheck`, `test` scripts untouched.
  - Add dedicated `cf:setup`, `build:pages`, and `deploy:pages` scripts cleanly.

---

### `CFP-F08` — Lack of Regression Coverage for Pages Adapter, D1 `admin_config` Persistence, & Idempotent Provisioner
- **Files & Lines:** `tests/` (`8` test files, `61` tests at `BASELINE-03`)
- **Code Proof (`vitest.config.ts:6-7`):**
  ```ts
  include: ["tests/**/*.test.ts"],
  ```
- **Why This Is Critical:**
  - No tests currently cover `functions/[[path]].ts`, D1 `admin_config` survival across isolate resets, or `scripts/cf-auto-setup.mjs` idempotency (ensuring Build #2 does not recreate D1/R2 or overwrite secrets!).
- **Required Fix & Scope Lock (`CFP-Phase-05`):**
  - Add `tests/cf-pages.test.ts` validating all of the above with mocked Cloudflare API responses, update `docs/` + `project/` + `README.md`, and freeze `BASELINE-04`.

---

## Audit Findings to Phase & Scope Lock Mapping

| Audit ID | Finding | Target Phase | Exact Scope Lock (Allowed Files) |
| --- | --- | --- | --- |
| `CFP-F01` | Stateless isolate breaks RAM `claimedCredentials` | **CFP-Phase-01** | `schema.sql`, `src/types.ts`, `src/storage/d1.ts`, `src/admin/auth.ts`, `server.ts` (`createInMemoryD1` `admin_config` only) |
| `CFP-F02`, `CFP-F03` | No `functions/[[path]].ts`, Hono v5 subpath absence, `dist/index.html` hazard | **CFP-Phase-02** | `functions/[[path]].ts`, `tsconfig.json`, `scripts/cf-build-pages.mjs` |
| `CFP-F04`, `CFP-F05`, `CFP-F06` | Placeholder `wrangler.toml`, manual D1/R2 setup, secret overwrite hazard | **CFP-Phase-03** | `scripts/cf-auto-setup.mjs`, `.gitignore` |
| `CFP-F07` | Missing safe `build:pages` / `deploy:pages` scripts & env examples | **CFP-Phase-04** | `package.json`, `.env.example`, `.dev.vars.example` |
| `CFP-F08` | Missing automated tests & Pages/Auto-Setup docs sync | **CFP-Phase-05** | `tests/cf-pages.test.ts`, `README.md`, `docs/**`, `project/**`, `notes/**` |
