# 006 — Cloudflare Pages API, Idempotency & Secret-Preservation Contract

- **Baseline Reference:** `BASELINE-03` (`notes/BASELINE/03_CONTROL_PANEL_BASELINE_FREEZE.md`)
- **Last Updated:** `2026-12-17`

---

## 1. Environment Variables Contract

| Variable | Required For Auto-Setup | Default When Omitted | Behavior |
| --- | --- | --- | --- |
| `CLOUDFLARE_API_TOKEN` | Yes (to enable remote CF setup) | None | Must have `D1:Edit`, `Workers R2 Storage:Edit`, `Cloudflare Pages:Edit`. If unset, auto-setup skips cleanly (`exit 0`). |
| `CLOUDFLARE_ACCOUNT_ID` | Yes (to enable remote CF setup) | None | Target Cloudflare account UUID. If unset, auto-setup skips cleanly (`exit 0`). |
| `CF_PAGES_PROJECT` | Optional | `CF_PAGES` project or `mcp-nexus` (`wrangler.toml` `name`) | Target Cloudflare Pages project name. |
| `CF_D1_DATABASE_NAME` | Optional | `mcp-nexus-db` | Reuses existing D1 DB matching this name or creates once if missing. |
| `CF_R2_BUCKET_NAME` | Optional | `mcp-nexus-storage` | Reuses existing R2 bucket matching this name or creates once if missing. |
| `SECRET_SLUG` | Optional | Auto-generated 32-hex CSPRNG **only if missing on CF** | Never overwritten if already set in Pages project env vars. |
| `ENCRYPTION_KEY` | Optional | Auto-generated 32-byte key **only if missing on CF** | **CRITICAL:** Never overwritten once set; overwriting breaks decryption of all stored D1 tokens. |
| `ADMIN_USERNAME` | Optional | `admin` | Used only when `ADMIN_PASSWORD` is configured or during initial env seed. |
| `ADMIN_PASSWORD` | Optional | None (triggers `ALLOW_ADMIN_SETUP=true` when absent) | If provided & missing on CF, uploaded as `secret_text`. Never overwritten if already configured on CF. |

---

## 2. Idempotent "Create-Once, Reuse-Forever" Flow (`scripts/cf-auto-setup.mjs`)

```text
Start Build
   │
   ├─► Check CLOUDFLARE_API_TOKEN & CLOUDFLARE_ACCOUNT_ID
   │      ├─ Missing both ──► Log "[cf-auto-setup] skipped" & exit 0 (Local/CI safe)
   │      └─ Missing only one ──► Fail fast with clear error
   │
   ├─► Step 1: D1 Database (CF_D1_DATABASE_NAME)
   │      ├─ GET /accounts/{id}/d1/database?name=... ── Found ──► Reuse existing uuid
   │      └─ Not found ──► POST /accounts/{id}/d1/database ──► Capture new uuid
   │
   ├─► Step 2: Idempotent Schema & Column Sync
   │      ├─ POST /accounts/{id}/d1/database/{uuid}/query (schema.sql statements)
   │      └─ PRAGMA table_info(mcp_servers) ──► ALTER TABLE only for missing columns
   │
   ├─► Step 3: R2 Bucket (CF_R2_BUCKET_NAME)
   │      ├─ GET /accounts/{id}/r2/buckets/{name} ── 200 OK ──► Reuse existing bucket
   │      └─ 404 Not Found ──► POST /accounts/{id}/r2/buckets (name)
   │
   ├─► Step 4: Inspect Pages Project (GET /accounts/{id}/pages/projects/{project})
   │      ├─ Set `compatibility_date` (default `2025-03-01` if unset) & merge `nodejs_compat` into `compatibility_flags`
   │      ├─ Existing D1 binding `DB` / R2 binding `STORAGE` ──► Keep or update if missing/different
   │      └─ Existing env_vars (`SECRET_SLUG`, `ENCRYPTION_KEY`, `ADMIN_PASSWORD`, ...)
   │             ├─ Already present on CF ──► DO NOT TOUCH / DO NOT OVERWRITE
   │             └─ Missing on CF ──► Add once (user env or CSPRNG) as `type: "secret_text"` (refuses mismatched sibling `ENCRYPTION_KEY` when sharing D1)
   │      └─ PATCH /accounts/{id}/pages/projects/{project} (production & preview)
   │
   └─► Step 5: Emit Build Artifacts
          ├─ Write git-ignored `wrangler.pages.toml` (leaves `wrangler.toml` untouched)
          └─ `scripts/cf-build-pages.mjs` creates `dist/_routes.json` (NO `index.html`)
```

---

## 3. Cloudflare Pages Routing Contract (`functions/[[path]].ts` + `dist/`)

- **Hono v5 Compatibility:** `hono@5.0.3` omits `hono/cloudflare-pages`. `functions/[[path]].ts` invokes `app.fetch(context.request, context.env, context)` directly.
- **No Static `index.html`:** `dist/` must contain **only** `_routes.json` and `.keep` (never `index.html`) so `GET /` executes `src/index.ts:61-67` (HTML browser `302 -> /admin`; API scanner `404 { error: "Not found" }`).
- **Worker Config Isolation:** Root `wrangler.toml` retains `main = "src/index.ts"` so standard Cloudflare Workers deployments remain unaffected.

---

## 4. Important Deployment Behavior (Dashboard Git Build vs CLI Deploy)

| Deployment Method | First-Ever Build Behavior | Subsequent Rebuild Behavior |
| --- | --- | --- |
| **CLI / CI (`npm run deploy:pages` via `scripts/cf-deploy-pages.mjs`)** | Runs `build:pages` then `wrangler pages deploy dist --project-name <resolved>` (without `--config`). D1, R2, schema, `nodejs_compat`, bindings, and secrets are live immediately on Deployment #1. | Reuses exact existing D1, R2, and credentials; applies schema idempotently. |
| **Cloudflare Pages Dashboard Git Build (`npm run build:pages`)** | Provisions D1, R2, schema, `nodejs_compat`, bindings, and missing secrets via API during the build step. Unbound-DB/R2 requests before Retry return clean `503` / MCP `isError` hints. Trigger **1 Retry deployment** after Build #1 so the runtime isolate receives attached bindings. | Zero manual action needed — **100% automatic**, reuses existing D1, R2, and credentials forever. |
