# 002 — Scope-Locked Fix Roadmap (Cloudflare Pages & Functions Readiness)

- **Target Baseline:** `BASELINE-04` -> `BASELINE-05` (after execution)
- **Safety Guarantee:** Zero breaking changes to MCP meta-tools (`src/server.ts`), Web Control Panel (`/admin`), OAuth 2.0 (`src/proxy/oauth.ts`), SSRF proxy (`src/proxy/transport.ts`), crypto (`src/utils/crypto.ts`), R2 offload (`src/storage/r2.ts`), D1 queries (`src/storage/d1.ts`), Node local dev (`npm run dev`), or Cloudflare Workers config (`wrangler.toml`).

---

## Part 1 — Exact Files, Cloudflare APIs & Functions Matrix

### A. Files to Add or Edit (Across All Fix Phases)
| File | Action | Exact Change & Proof Reference | Phase |
| --- | --- | --- | --- |
| `package.json` | Edit | Declare `"wrangler": "^4.175.0"` in `devDependencies`; replace invalid `npx wrangler pages deploy dist --config wrangler.pages.toml` with `node scripts/cf-deploy-pages.mjs` (`BUG-CFP-01`) | `PFR-Phase-01` |
| `scripts/cf-deploy-pages.mjs` | **New File** | Resolves Pages project name (`CF_PAGES_PROJECT` -> `.pages.dev`-safe URL parser -> `wrangler.toml` `name` -> `"mcp-nexus"`), runs `npx wrangler pages deploy dist --project-name <name> [--branch <branch>]` WITHOUT forbidden `--config` flag (`BUG-CFP-01`) | `PFR-Phase-01` |
| `scripts/cf-auto-setup.mjs` | Edit | (1) Fix `inferProjectNameFromUrl` for 4-label `https://<hash>.<project>.pages.dev` preview URLs (`BUG-CFP-03A`); (2) Paginate `GET /d1/database` (`page=1..N`) (`BUG-CFP-03C`); (3) Sync `compatibility_date: "2025-03-01"` & merge `compatibility_flags: ["nodejs_compat"]` (`BUG-CFP-02`); (4) Guard against mismatched cross-env `ENCRYPTION_KEY` generation when shared D1 already has an encrypted `ENCRYPTION_KEY` in the sibling env (`BUG-CFP-03B`) | `PFR-Phase-01` |
| `src/admin/routes.ts` | Edit | Add lightweight `env.DB` / `env.STORAGE` availability middleware on Control API & `/api/oauth/callback` returning clear `503` instead of `500 TypeError` when Pages Build #1 awaits binding retry (`BUG-CFP-04`) | `PFR-Phase-02` |
| `src/server.ts` | Edit (Minimal Guard) | Return actionable MCP `isError: true` when `env.DB` / `env.STORAGE` is unbound rather than raw `TypeError` (`BUG-CFP-04`) | `PFR-Phase-02` |
| `server.ts` | Edit | Include optional `adminConfig` in `LocalSnapshotState` (`initPersistence`, `createInMemoryD1`, `triggerSave`) so Node local snapshot persists bootstrapped `/admin` credentials (`BUG-CFP-05`) | `PFR-Phase-02` |
| `tests/cf-pages.test.ts` (+ `tests/admin.test.ts`) | Edit | Add tests for: preview `.pages.dev` URL project inference, `compatibility_flags` preservation + `nodejs_compat` injection, cross-env `ENCRYPTION_KEY` mismatch guard, D1 pagination, `cf-deploy-pages.mjs` command builder (no `--config`), unbound `env.DB` `503`/`isError`, and `server.ts` `adminConfig` persistence | `PFR-Phase-03` |
| `docs/getting-started/{index,installation,system-requirements,deployment}.md`, `docs/help/index.md`, `notes/cf-pages-auto-setup-plan/006-CLOUDFLARE-PAGES-API-AND-CONTRACT.md`, `project/**`, `notes/BASELINE/**` | Edit / Sync | Remove obsolete Workers-only/Zero-UI claims, sync `deploy:pages` / `wrangler` devDep docs, fix `POST /r2/buckets` contract doc, and freeze `BASELINE-05` (`BUG-CFP-06`) | `PFR-Phase-03` |

### B. Cloudflare REST API v4 Endpoints Audited (No New Unknown APIs Needed — Only Fixes to Existing Calls)
1. `GET /accounts/{account_id}/d1/database?name={name}&per_page=100&page={n}` — **Update:** loop `result_info.total_pages` so >100 DB accounts never miss existing DBs.
2. `POST /accounts/{account_id}/d1/database` — Verified clean (create-once).
3. `POST /accounts/{account_id}/d1/database/{uuid}/query` — Verified clean (idempotent DDL + `PRAGMA table_info` additive column sync).
4. `GET /accounts/{account_id}/r2/buckets/{name}` & `POST /accounts/{account_id}/r2/buckets` — Verified clean (create-once, 409 conflict recheck).
5. `GET /accounts/{account_id}/pages/projects/{project}` — Verified clean.
6. `POST /accounts/{account_id}/pages/projects` & `PATCH /accounts/{account_id}/pages/projects/{project}` — **Update:** include `compatibility_date` (default `"2025-03-01"` when missing) and merge `"nodejs_compat"` into `compatibility_flags` alongside existing `d1_databases`, `r2_buckets`, and non-overwriting `env_vars`.

### C. Strictly Untouched Files (Invariant Lock)
- `functions/[[path]].ts` (verified working & compiled cleanly)
- `scripts/cf-build-pages.mjs` (verified clean)
- `wrangler.toml`, `schema.sql`, `src/types.ts`, `src/cloudflare-env.d.ts`
- `src/index.ts`, `src/admin/auth.ts`, `src/admin/ui.ts`
- `src/proxy/transport.ts`, `src/proxy/oauth.ts`, `src/proxy/client.ts`
- `src/storage/d1.ts`, `src/storage/r2.ts`, `src/utils/crypto.ts`

---

## Part 2 — Compact 3-Phase Execution Roadmap With Strict Scope Locks

### `PFR-Phase-01` — Fix Pages Auto-Setup & CLI Deploy Pipeline (`BUG-CFP-01`, `BUG-CFP-02`, `BUG-CFP-03`)
- **Scope Lock (Allowed ONLY):** `package.json`, `scripts/cf-auto-setup.mjs`, `scripts/cf-deploy-pages.mjs` (new).
- **Strictly Untouched:** All `src/**`, `functions/**`, `server.ts`, `schema.sql`, `wrangler.toml`, `docs/**`.
- **Implementation Targets:**
  1. Add `"wrangler": "^4.175.0"` to `package.json` `devDependencies` and point `deploy:pages` to `npm run build:pages && node scripts/cf-deploy-pages.mjs` (eliminating forbidden `--config wrangler.pages.toml`).
  2. Create `scripts/cf-deploy-pages.mjs` exposing testable `buildDeployCommandArgs(options)` and executing `wrangler pages deploy dist --project-name <resolved>` (plus optional `--branch`).
  3. Update `scripts/cf-auto-setup.mjs`:
     - Export & fix `inferProjectNameFromUrl` for `https://<hash>.<project>.pages.dev` preview URLs vs `https://<project>.pages.dev`.
     - Add pagination loop in `ensureD1Database`.
     - Sync `compatibility_date` (`"2025-03-01"` default if unset) & non-destructive `compatibility_flags` merge (`"nodejs_compat"`) in `syncPagesProject`.
     - Prevent cross-env `ENCRYPTION_KEY` split when one env already holds a redacted `secret_text` key and the sibling env shares the same `dbUuid` without a user-supplied `ENCRYPTION_KEY`.
- **Verification Gate:** `npm run typecheck`, `npm run build:pages`, CLI dry check on `cf-deploy-pages.mjs` arg resolution, zero `--config` flag passed to `wrangler pages deploy`.

### `PFR-Phase-02` — Runtime Binding Safety & Node Snapshot `adminConfig` Parity (`BUG-CFP-04`, `BUG-CFP-05`)
- **Scope Lock (Allowed ONLY):** `src/admin/routes.ts`, `src/server.ts`, `server.ts`.
- **Strictly Untouched:** `functions/**`, `scripts/**`, `package.json`, `src/index.ts`, `src/admin/{auth,ui}.ts`, `src/proxy/**`, `src/storage/**`, `src/utils/**`.
- **Implementation Targets:**
  1. In `src/admin/routes.ts`, guard `/api/admin/*` and `/api/oauth/callback` against missing `c.env.DB` (and `/api/admin/r2` against missing `c.env.STORAGE`), returning clean `503` JSON with actionable Build #1 Retry hint instead of `500 TypeError`.
  2. In `src/server.ts`, guard `env.DB` (all tools) and `env.STORAGE` (`call_tool`, `read_r2_output`) so unbound CF environments return structured `isError: true` MCP errors instead of crashing.
  3. In `server.ts`, add optional `adminConfig?: AdminConfigRecord | null` to `LocalSnapshotState` (loading/saving atomically while keeping older v1 snapshot files 100% compatible).
- **Verification Gate:** `compile_applet`, `lint_applet`, `npm test`, manual check confirming `server.ts` loads snapshots with or without `adminConfig`.

### `PFR-Phase-03` — Regression Tests, Documentation Sync & `BASELINE-05` Freeze (`BUG-CFP-06`)
- **Scope Lock (Allowed ONLY):** `tests/cf-pages.test.ts`, `docs/**`, `project/**`, `notes/**`.
- **Strictly Untouched:** All runtime code (`src/**`, `functions/**`, `scripts/**`, `server.ts`, `package.json`, `wrangler.toml`, `schema.sql`).
- **Implementation Targets:**
  1. Expand `tests/cf-pages.test.ts` to cover all 5 bug fixes (`inferProjectNameFromUrl` preview hashes, `compatibility_flags` merge, cross-env `ENCRYPTION_KEY` mismatch guard, multi-page D1 list pagination, `cf-deploy-pages.mjs` args, and `503`/MCP `isError` unbound `DB`/`STORAGE` responses).
  2. Sync all stale `docs/` files (`system-requirements.md`, `installation.md`, `index.md`, `help/index.md`) and `notes/cf-pages-auto-setup-plan/006-CLOUDFLARE-PAGES-API-AND-CONTRACT.md` (`POST /r2/buckets` + real scripts/test counts).
  3. Update `project/` logs/modules and freeze `notes/BASELINE/05_CF_PAGES_READINESS_BASELINE_FREEZE.md`.
- **Verification Gate:** `compile_applet`, `lint_applet`, `npm run build:pages`, `npm test` (100% passing), folder `README.md`/`MANIFEST.md` completeness audit, `CLEAN_NO_NODE_BUILTINS` check in `src/` & `functions/`.

---

## বাংলায় পরিকল্পনা ও স্কোপ-লক সারাংশ (Bangla Plan Overview)

- **মোট ৩টি নিরাপদ, Scope-Locked ফেজে সব বাগ ফিক্স করা হবে:**
  1. **`PFR-Phase-01` (Pages ডিপ্লয় ও Auto-Setup ফিক্স):** `package.json` + `scripts/cf-deploy-pages.mjs` দিয়ে `--config` বাগ সরানো হবে এবং `wrangler` devDependency যোগ করা হবে; `scripts/cf-auto-setup.mjs`-এ প্রিভিউ URL প্রজেক্ট-নাম ফিক্স, D1 পেজিনেশন, `nodejs_compat` / `compatibility_date` সিঙ্ক, এবং ক্রস-এনভায়রনমেন্ট `ENCRYPTION_KEY` সেফটি গার্ড যোগ করা হবে।
  2. **`PFR-Phase-02` (Runtime `503` গার্ড ও Node `adminConfig` সেভ):** প্রথম বিল্ডের পর `env.DB`/`env.STORAGE` না থাকলে `500` ক্র্যাশের বদলে পরিষ্কার `503` ও `isError` মেসেজ দেবে, এবং `server.ts`-এর লোকাল JSON ফাইলে `/admin` অ্যাকাউন্টও সংরক্ষণ হবে।
  3. **`PFR-Phase-03` (টেস্ট, ডকুমেন্টেশন সিঙ্ক ও `BASELINE-05`):** সব নতুন ফিক্সের জন্য Vitest টেস্ট যোগ করা হবে, `docs/` ও `notes/`-এর পুরোনো ভুল তথ্য ঠিক করা হবে, এবং নতুন বেসলাইন ফ্রিজ করা হবে।

- **অপরিবর্তিত থাকবে:** MCP-এর ৬টি মেটা-টুল, `/admin` UI ডিজাইন, OAuth 2.0, SSRF সুরক্ষা, AES-GCM এনক্রিপশন, R2 অফলোডিং, `functions/[[path]].ts`, এবং `wrangler.toml`।
