# 001 — Full Source-Code Forensic Audit (`BASELINE-04` -> Cloudflare Pages & Functions Readiness)

- **Audit Date:** `2026-12-17`
- **Audited Baseline:** `BASELINE-04` (`notes/BASELINE/04_CF_PAGES_AUTO_SETUP_BASELINE_FREEZE.md`)
- **Verified Toolchain:** `node v22.24.0`, `wrangler@4.175.0` (`node_modules/wrangler`), `hono@5.0.3`, `@modelcontextprotocol/sdk@1.32.2`, `vitest@2.1.8` (`9/9` test files, `66/66` tests passing, `tsc --noEmit` 0 errors)
- **Strict Ground-Truth Rule:** Every status, bug, mismatch, and proof below comes strictly from reading live files in this repository and inspecting/running `node_modules/wrangler/wrangler-dist/cli.js`.

---

## Part 1 — Complete Repository Forensic Inventory (Pages, Features, Functions, APIs, Modules & Manifests)

### 1.1 Edge & HTTP Entrypoints (`src/index.ts`, `functions/[[path]].ts`, `server.ts`)
| Surface / Route | Exact Source Location | Status | Verified Behavior |
| --- | --- | --- | --- |
| Cloudflare Pages Catch-All Adapter | `functions/[[path]].ts:16-30` | Working (Verified w/ Wrangler build) | `onRequest(context)` wraps `waitUntil`/`passThroughOnException` and delegates directly to `app.fetch(context.request, context.env as Env, executionCtx)`. Compiles cleanly with `wrangler pages functions build functions`. |
| Pages Static Asset Output | `scripts/cf-build-pages.mjs:17-53` | Working | Generates `dist/_routes.json` (`include: ["/*"]`, `exclude: []`) and `dist/.keep`; deletes/forbids `dist/index.html` so `GET /` is never shadowed by static HTML. |
| Health Check (`GET /health`) | `src/index.ts:50-52` | Working | Returns `200` `{"status":"ok","service":"mcp-nexus"}` with baseline security headers. |
| Root Route (`GET /`) | `src/index.ts:61-67` | Working | `Accept: text/html` -> `302` redirect to `/admin`; non-HTML clients -> `404 {"error":"Not found"}`. |
| Web Control Panel UI (`GET /admin`) | `src/index.ts:55-58` + `src/admin/ui.ts:3-2085` | Working | Serves self-contained responsive HTML/CSS/JS Control Panel with `ADMIN_PANEL_CSP`, Group sidebar, auth filters, Master URL masking/copy, OAuth PKCE launch, Tools/Logs/R2 drawer, and zero embedded secrets. |
| Admin Auth Endpoints (`/api/admin/{session,setup,login,logout}`) | `src/index.ts:83-86` + `src/admin/auth.ts:283-456` | Partial Gap (`server.ts` snapshot) | HMAC-SHA256 `HttpOnly` cookies (`SameSite=None; Partitioned` on HTTPS), 5-min/10-try rate limit (`429`), Same-Origin CSRF (`403`), PBKDF2-SHA256 D1 `admin_config` durability. *(Gap: `server.ts` snapshot omits `adminConfig` — see `BUG-CFP-05`).* |
| Admin REST API & OAuth Callback (`/api/admin/*`, `/api/oauth/callback`) | `src/admin/routes.ts:278-1138` | Runtime Unbound-D1 Crash Risk | 10 endpoints (`overview`, `servers` CRUD + `test`, `oauth/start`, `oauth/callback`, `logs`, `r2`). *(Risk: crashes with `500 TypeError` if `env.DB`/`env.STORAGE` not yet attached after Pages Git Build #1 — see `BUG-CFP-04`).* |
| Stealth MCP Endpoints (`/:secret/mcp`, `/:secret/sse`) | `src/index.ts:90-165` | Working | Constant-time `SECRET_SLUG` validation (`constantTimeEqual`), 1 MiB body limit (`413`), stateless `WebStandardStreamableHTTPServerTransport`, redacted `onError`. |
| Master MCP Meta-Tools (`6` tools) | `src/server.ts:94-1009` | Working | `connect_mcp`, `edit_mcp`, `list_mcps`, `call_tool`, `disconnect_mcp`, `read_r2_output` — full Zod validation, D1 cache, OAuth auto-refresh, >15k char R2 offload, redacted errors. |
| Node.js Local/Container Server | `server.ts:1-660` | Partial Gap (`BUG-CFP-05`) | `@hono/node-server` on port `3000` with in-memory D1/R2 and atomic JSON snapshot (`MCP_NEXUS_DATA_FILE`). |

### 1.2 Storage, Security, Proxy & Build Modules
- `src/types.ts:1-132`: All domain types (`Env`, `AdminConfigRecord`, `McpServerRecord`, `OAuth2Config`, `OAuth2TokenBundle`, `ExecutionLogRecord`, `OAuthStateRecord`).
- `src/cloudflare-env.d.ts:1-53`: Minimal `D1Database` & `R2Bucket` shims for Node/TS compatibility.
- `src/utils/crypto.ts:1-326`: Web Crypto AES-256-GCM (`encryptSecret`/`decryptSecret`), HMAC-SHA256 sessions, PBKDF2-SHA256 (`100_000` iterations), `constantTimeEqual`, `redactSensitiveText`. Zero `node:*` imports.
- `src/storage/d1.ts:1-591`: Parameterized D1 queries for `mcp_servers`, `execution_logs`, `oauth_states`, and `admin_config` (`getAdminConfig`, `saveAdminConfigIfEmpty`). Zero `node:*` imports.
- `src/storage/r2.ts:1-147`: `15,000`-char R2 offload threshold (`outputs/`), key traversal validation, `10 MiB` max read limit. Zero `node:*` imports.
- `src/proxy/transport.ts:1-363` & `src/proxy/oauth.ts:1-501` & `src/proxy/client.ts:1-217`: SSRF protection (IPv4/IPv6/CGNAT/redirect guards), Streamable HTTP -> SSE auto-detection, OAuth 2.0 PKCE `S256` & Client Credentials + 60s pre-expiry refresh rotation. Zero `node:*` imports.
- `schema.sql:1-60`: 4 tables (`mcp_servers`, `execution_logs`, `oauth_states`, `admin_config`) + 4 indexes (`8` DDL statements verified).
- `scripts/cf-auto-setup.mjs:1-557`: Idempotent Cloudflare REST API v4 auto-provisioner (**contains `BUG-CFP-02` & `BUG-CFP-03`**).

### 1.3 Manifests & Documentation Folders Audit
- Folder parity check (`for d in $(find notes project docs -type d)`): All directories across `notes/`, `project/`, and `docs/` contain both `README.md` and `MANIFEST.md` (`DIR_CHECK_DONE`).
- **Stale Documentation Drift Detected:** Listed under `BUG-CFP-06` below.

---

## Part 2 — Exact Forensic Bug, Mismatch & Missing-Item Proofs

### `BUG-CFP-01` (CRITICAL DEPLOYMENT BLOCKER) — `npm run deploy:pages` Always Crashes With Wrangler `FatalError` & `wrangler` Missing From `package.json`
- **File 1 (`package.json:10-11, 23-26`):**
  ```json
    "build:pages": "node scripts/cf-auto-setup.mjs && node scripts/cf-build-pages.mjs && tsc --noEmit",
    "deploy:pages": "npm run build:pages && npx wrangler pages deploy dist --config wrangler.pages.toml",
  ...
  "devDependencies": {
    "typescript": "^7.0.2",
    "vitest": "^2.1.8"
  }
  ```
- **Wrangler Internal Source Proof (`node_modules/wrangler/wrangler-dist/cli.js:175722-175746`):**
  ```js
      config: {
        description: "Pages does not support custom paths for the Wrangler configuration file",
        type: "string",
        hidden: true
      },
      ...
      if (args.config) throw new FatalError("Pages does not support custom paths for the Wrangler configuration file", {
        code: 1,
        telemetryMessage: "pages deploy custom config unsupported"
      });
  ```
- **Live CLI Execution Proof (2026-12-17):**
  ```text
  $ npx --no-install wrangler pages deploy dist --config wrangler.pages.toml
  ✘ [ERROR] Pages does not support custom paths for the Wrangler configuration file
  ```
- **Compounding Config Conflict (`node_modules/wrangler/wrangler-dist/cli.js:175752-175765` + `wrangler.toml:3`):**
  When `--config` is removed, `wrangler pages deploy dist` calls `findWranglerConfig(process.cwd())`, discovers root `wrangler.toml` (`main = "src/index.ts"`, lacking `pages_build_output_dir`), fails `isPagesConfig` (`FatalError code 159`), ignores `wrangler.toml` with a warning, and has **no `projectName`** unless `--project-name <name>` is explicitly passed! Similarly, `docs/getting-started/system-requirements.md:7` states Wrangler is a devDependency (`wrangler@^4.175.0`), yet `wrangler` is omitted from `package.json:23-26` (`devDependencies`), even though `node_modules/wrangler` (`4.175.0`) happens to be present locally.

---

### `BUG-CFP-02` (HIGH RUNTIME CONFIG GAP) — `scripts/cf-auto-setup.mjs` Fails to Sync `compatibility_date` & `compatibility_flags: ["nodejs_compat"]` to Cloudflare Pages
- **Code Proof (`scripts/cf-auto-setup.mjs:297-303` & `318-420`):**
  ```js
  if (!projectRes.ok) {
    projectRes = await client.request("POST", "/pages/projects", {
      name: projectName,
      production_branch: productionBranch,
    });
    projectCreated = true;
  }
  ...
  for (const targetEnv of ["production", "preview"]) {
    const current = configs[targetEnv] ?? {};
    const existingD1 = current.d1_databases ?? {};
    const existingR2 = current.r2_buckets ?? {};
    const existingVars = current.env_vars ?? {};
  ```
- **Mismatch Proof (`wrangler.toml:4-5` vs. `scripts/cf-auto-setup.mjs`):**
  Root `wrangler.toml:4-5` explicitly sets:
  ```toml
  compatibility_date = "2025-03-01"
  compatibility_flags = ["nodejs_compat"]
  ```
  And `scripts/cf-auto-setup.mjs:435-436` writes those exact settings into `wrangler.pages.toml` (which `wrangler pages deploy` ignores!). Yet `syncPagesProject` **never inspects or patches `compatibility_date` or `compatibility_flags`** in `POST` or `PATCH /accounts/{id}/pages/projects/{project}`. As a result, a freshly provisioned Pages project runs with Cloudflare's legacy default compatibility date and **without** `nodejs_compat`! *(Note: In Cloudflare Pages API v4 `PATCH`, `compatibility_flags` is an array that replaces rather than appends, so existing flags must be read and preserved before adding `"nodejs_compat"`.)*

---

### `BUG-CFP-03` (CRITICAL — Preview Branch Project-Name Misdetection, Shared-D1 Cross-Env `ENCRYPTION_KEY` Split & D1 Pagination)
- **Bug 3A — Preview Deployment URL Bug (`scripts/cf-auto-setup.mjs:50-58`):**
  ```js
  function inferProjectNameFromUrl(rawUrl) {
    if (!rawUrl) return null;
    try {
      const hostname = new URL(rawUrl).hostname;
      const label = hostname.split(".")[0];
      return label && label.length > 0 ? label : null;
    } catch {
      return null;
    }
  }
  ```
  On any non-production branch in Cloudflare Pages CI, Cloudflare sets `CF_PAGES_URL = "https://<commit-hash>.<project-name>.pages.dev"` (4 DNS labels). `hostname.split(".")[0]` extracts **`<commit-hash>`** (e.g., `"6b3e1f2a"`), NOT `<project-name>`, causing `cf-auto-setup.mjs` to query/create a bogus project named after the commit hash!
  - Exact rule for `*.pages.dev`: if `labels.length === 4 && hostname.endsWith(".pages.dev")`, project name is `labels[1]` (`labels[labels.length - 3]`); if `labels.length === 3 && hostname.endsWith(".pages.dev")`, project name is `labels[0]`. Custom domains should fall through to `CF_PAGES_PROJECT` / `readWranglerWorkerName` unless explicitly matching `.pages.dev`.

- **Bug 3B — Cross-Environment `ENCRYPTION_KEY` Divergence on Shared D1 (`scripts/cf-auto-setup.mjs:308-363`):**
  ```js
  const sharedSecretSlug = env.SECRET_SLUG?.trim() || generateSecretSlug();
  const sharedEncryptionKey =
    env.ENCRYPTION_KEY?.trim() || generateEncryptionKey();
  ...
  for (const targetEnv of ["production", "preview"]) {
    ...
    if (existingD1.DB?.id !== dbUuid) {
      envPatch.d1_databases = { ...existingD1, DB: { id: dbUuid } };
    }
    ...
    if (!Object.prototype.hasOwnProperty.call(existingVars, "ENCRYPTION_KEY")) {
      varsPatch.ENCRYPTION_KEY = {
        type: "secret_text",
        value: sharedEncryptionKey,
      };
    }
  ```
  Both `production` and `preview` bind to the **exact same `dbUuid`** (`mcp-nexus-db`). If an operator manually configured `ENCRYPTION_KEY` on `production` only (so Cloudflare GET returns `{ type: "secret_text", value: "" }` for `production` and omits it on `preview`) while omitting `ENCRYPTION_KEY` in build env, `syncPagesProject` generates a **brand-new random `ENCRYPTION_KEY` for `preview`**! Preview writes rows encrypted with Key B into shared `mcp-nexus-db`, breaking AES-GCM decryption in Production (Key A). If `ENCRYPTION_KEY` already exists in one environment (`production` or `preview`) and is missing in the other, `cf-auto-setup.mjs` must refuse generating a mismatched second random key unless `env.ENCRYPTION_KEY` was explicitly supplied (or `CF_D1_DATABASE_NAME` differs)!

- **Bug 3C — D1 Listing Pagination Cap (`scripts/cf-auto-setup.mjs:170-182`):**
  `GET /d1/database?name=...&per_page=100` reads only page `1`. Accounts with `> 100` substring matches containing `"mcp-nexus-db"` would miss an existing exact-named database and fail or create a conflict instead of paging `page=1..total_pages`.

---

### `BUG-CFP-04` (HIGH RUNTIME CRASH RISK) — Missing `env.DB` / `env.STORAGE` Binding Guard During Initial Dashboard Build #1 Window
- **Code Proof (`src/admin/routes.ts:285-290` & `src/server.ts:808`):**
  ```ts
  // src/admin/routes.ts:285-290
  router.get("/api/admin/overview", async (c) => {
    const [servers, groups, recentLogs] = await Promise.all([
      listMcpServers(c.env.DB),
      listGroups(c.env.DB),
      listExecutionLogs(c.env.DB, { limit: 10 }),
    ]);
  ```
  Because Cloudflare Pages Dashboard Git Builds apply newly patched project bindings (`DB`, `STORAGE`) starting on the *next* deploy after Build #1 (`docs/getting-started/deployment.md:45`), any request hitting `src/admin/routes.ts` or `src/server.ts` if `c.env.DB` or `c.env.STORAGE` is undefined throws an unhandled `TypeError: Cannot read properties of undefined (reading 'prepare')`, triggering `500 Internal server error` (`src/index.ts:172-183`). Returning structured `503 Service Unavailable` JSON (in `routes.ts`) and MCP `isError: true` (in `src/server.ts`) prevents unhandled 500 crashes and guides the user immediately.

---

### `BUG-CFP-05` (HIGH — `server.ts` Snapshot Drops `adminConfig` & `tsconfig.json` Excludes `tests/`)
- **Code Proof (`server.ts:27-34, 129, 616-624`):**
  ```ts
  interface LocalSnapshotState {
    version: 1;
    nextServerId: number;
    nextLogId: number;
    servers: McpServerRecord[];
    logs: ExecutionLogRecord[];
    r2: Array<[string, StoredR2Entry]>;
  }
  // ...
  let adminConfig: AdminConfigRecord | null = null; // <-- NOT loaded from initialState & NOT saved in triggerSave()!
  ```
  When running Node locally with `MCP_NEXUS_DATA_FILE` and `ALLOW_ADMIN_SETUP=true`, `servers`/`logs`/`r2` survive restarts while `adminConfig` vanishes, forcing re-setup after every restart.
- **Typecheck Scope Proof (`tsconfig.json:12`):**
  `"include": ["src/**/*.ts", "src/**/*.d.ts", "server.ts", "functions/**/*.ts"]` — `tests/*.ts` and `scripts/*.mjs` are outside `tsc --noEmit`.

---

### `BUG-CFP-06` (MEDIUM — Documentation & Manifest Contract Drift Across `docs/` & `notes/`)
1. `docs/getting-started/system-requirements.md:7`: Claims `wrangler@^4.175.0` is installed as a `devDependency` (missing from `package.json:23-26`).
2. `docs/getting-started/system-requirements.md:19`: Claims **"Headless API-only Worker: Zero HTML, CSS, React, or browser UI assets."** (false since `src/admin/ui.ts` `/admin` Web Control Panel UI was added in `CP-Phase-06`).
3. `docs/getting-started/installation.md:18, 29-37`: References non-existent scripts (`npm run dev` -> `wrangler dev`, `npm run deploy`, `npm run build:check`, `npm run db:init:local`, `npm run db:init:remote`) and outdated test counts (`50-test Vitest suite`, `All 6 unit & integration test suites` vs actual `9` files / `66` tests in `package.json:5-15`).
4. `docs/getting-started/index.md:8` & `docs/help/index.md:4`: Reference non-existent `npm run build:check` / `npm run deploy` and `"zero-UI architecture"`.
5. `notes/cf-pages-auto-setup-plan/006-CLOUDFLARE-PAGES-API-AND-CONTRACT.md:43`: Documents `PUT /accounts/{id}/r2/buckets/{name}` while actual `scripts/cf-auto-setup.mjs:261` uses `POST /r2/buckets`.

---

## বাংলা সারসংক্ষেপ (Bangla Summary of Forensic Audit)

১. **সোর্স কোড অডিট করে নিশ্চিত হওয়া গেছে:** পুরো `mcp-nexus` অ্যাপের মূল Edge কোড (`src/`, `functions/[[path]].ts`), MCP ৬টি মেটা-টুল, `/admin` কন্ট্রোল প্যানেল UI, AES-256-GCM ক্রিপ্টো, OAuth 2.0 PKCE, R2 অফলোডিং এবং `66/66` Vitest টেস্ট সঠিকভাবে কাজ করছে এবং কোনো `node:*` মডিউল `src/` বা `functions/`-এ ব্যবহার করা হয়নি।

২. **Cloudflare Pages & Functions বিল্ড/ডিপ্লয়ের ক্ষেত্রে আসল ৫টি বড় বাগ (Bug) এবং ডকুমেন্টেশন মিসম্যাচ পাওয়া গেছে:**
   - **`BUG-CFP-01` (সবচেয়ে বড় ব্লকার):** `package.json`-এর `deploy:pages` কমান্ডে `--config wrangler.pages.toml` পাস করা হয়েছে, যা `wrangler@4.175.0` সরাসরি **FatalError** দিয়ে ব্লক করে দেয় (`"Pages does not support custom paths for the Wrangler configuration file"`)। তাছাড়া `wrangler` নিজেও `package.json`-এর `devDependencies`-এ নেই।
   - **`BUG-CFP-02`:** `scripts/cf-auto-setup.mjs` Cloudflare API দিয়ে D1/R2/Secrets সেট করলেও Pages প্রজেক্টে `compatibility_date: "2025-03-01"` এবং `compatibility_flags: ["nodejs_compat"]` সেট করে না।
   - **`BUG-CFP-03`:** প্রিভিউ ব্রাঞ্চ ডিপ্লয়ে `CF_PAGES_URL` থাকে `https://<hash>.<project>.pages.dev` — কিন্তু `inferProjectNameFromUrl` ভুল করে `<hash>`-কে প্রজেক্টের নাম ধরে নেয়! এছাড়া `production`-এ আগে থেকে `ENCRYPTION_KEY` থাকলে আর `preview`-তে না থাকলে অটো-সেটআপ `preview`-র জন্য আলাদা নতুন র‍্যান্ডম কী বানিয়ে একই D1 ডাটাবেজের ডেটা ডিক্রিপশনে সমস্যা তৈরি করতে পারে। পাশাপাশি D1 লিস্টিংয়ে >100 ডাটাবেজের পেজিনেশন নেই।
   - **`BUG-CFP-04`:** ড্যাশবোর্ড গিট বিল্ডের একদম প্রথম রান (`Build #1`)-এর পর **Retry deployment** করার আগে কেউ `/admin` API বা MCP হিট করলে `env.DB` না থাকার কারণে `500 TypeError` ক্র্যাশ হয় — এটার বদলে পরিষ্কার `503` হ্যান্ডলিং দরকার।
   - **`BUG-CFP-05` ও `BUG-CFP-06`:** Node-এর `server.ts` স্ন্যাপশটে `admin_config` সেভ হয় না, এবং `docs/`-এর কিছু পুরোনো ফাইলে (`system-requirements.md`, `installation.md` ইত্যাদি) এখনো পুরোনো Workers-only কমান্ড ও "Zero HTML UI" লেখা আছে।

৩. **মূল প্রশ্ন — কোনো আগের ফিচার ভাঙা বা বদলানো ছাড়াই কি এটি নিখুঁতভাবে ফিক্স ও সেটআপ করা সম্ভব?**
   **হ্যাঁ, ১০০% সম্ভব।** `src/server.ts`, `src/proxy/*`, `src/storage/*`, `src/utils/crypto.ts`, `src/admin/{auth,ui}.ts`, `functions/[[path]].ts`, এবং `wrangler.toml`-এর মূল লজিকে কোনো হাত না দিয়েই মাত্র ৩টি ছোট **Scope-Locked Phase**-এ Cloudflare Pages + Auto-Provisioning-কে পুরোপুরি প্রোডাকশন-রেডি করা যাবে।
