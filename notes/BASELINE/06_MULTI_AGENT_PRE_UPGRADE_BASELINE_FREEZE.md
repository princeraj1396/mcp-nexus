# BASELINE-06 — Pre-Multi-Agent Hardening Active Baseline Freeze (`mcp-nexus`)

- **Baseline ID:** `BASELINE-06`
- **Freeze Timestamp:** `2026-12-17`
- **Status:** **ACTIVE CANONICAL BASELINE (Supersedes `BASELINE-05`)**
- **Previous Checkpoints Included:** `BASELINE-00` through `BASELINE-05` + Post-Build #1 Bugfix Patch `PFR-Patch-01`

---

## 1. Exact Verified Runtime & Repository Snapshot At Freeze

1. **Cloudflare Pages & Edge Entry (`src/index.ts`, `functions/[[path]].ts`, `scripts/cf-*.mjs`):**
   - `functions/[[path]].ts`: Exports `onRequest` delegating incoming Cloudflare Pages requests directly to `app.fetch(context.request, context.env, context)`.
   - `src/index.ts`:
     - Applies security headers (`X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`, `Cache-Control: no-store` except SSE).
     - Mounts `/health`, `/admin`, `/admin/` (`302 -> /admin`), `/admin/*` (`302 -> /admin`), `/` (HTML `302 -> /admin`, non-HTML `404`), `/api/admin/*` (with `1 MiB` cap), `/api/oauth/callback`, and `/:secret/mcp` + `/:secret/sse` (constant-time `SECRET_SLUG` validation).
     - Uses `isBrowserHtmlNavigation(c) && (await isAdminSetupPending(c.env))` to redirect browser HTML requests to `/admin` whenever first-run admin setup or Build #1 bindings are pending, preserving stealth `404`/`500`/`401` JSON for non-HTML/API requests.
     - Mounts stateless `createMasterMcpServer(env)` + `WebStandardStreamableHTTPServerTransport({ sessionIdGenerator: undefined })`.
2. **Admin Auth & Control Panel (`src/admin/auth.ts`, `src/admin/routes.ts`, `src/admin/ui.ts`):**
   - Supports env (`ADMIN_PASSWORD`), durable D1 (`admin_config` singleton), bootstrap (`ALLOW_ADMIN_SETUP=true`), and Build #1 pending-bindings detection (`bindingsPending: true` only when `DB`, `ENCRYPTION_KEY`, and `ADMIN_PASSWORD` are all missing).
   - Serves 10 authenticated REST endpoints + `/api/oauth/callback` + self-contained CSP-locked Control Panel UI (`/admin`).
   - Guards missing `DB`/`STORAGE` bindings with `503` JSON (`UNBOUND_D1`, `UNBOUND_R2`) and HTML notices.
3. **Master MCP Meta-Tools & Storage (`src/server.ts`, `src/storage/d1.ts`, `src/storage/r2.ts`, `src/proxy/*`, `src/utils/crypto.ts`):**
   - 6 MCP meta-tools: `connect_mcp`, `edit_mcp`, `list_mcps`, `call_tool`, `disconnect_mcp`, `read_r2_output`.
   - Web Crypto AES-256-GCM credential encryption, PBKDF2-SHA256 admin passwords, HMAC-SHA256 session cookies, constant-time string comparison, SSRF IP/redirect guard, `12s`/`15s`/`25s` timeouts, `>15,000` char R2 offloading, and `execution_logs` audit trail.
   - `server.ts` provides Node.js local/production parity with optional atomic JSON snapshot persistence (`MCP_NEXUS_DATA_FILE`) including `adminConfig`.
4. **D1 Database Schema (`schema.sql`):**
   - 4 tables (`mcp_servers`, `execution_logs`, `oauth_states`, `admin_config`) and 4 indexes.

---

## 2. Verification Proofs At Freeze

- **TypeScript Build (`compile_applet` / `tsc --noEmit`):** PASS (`0` errors)
- **Lint (`npm run lint` / `tsc --noEmit`):** PASS (`0` errors)
- **Pages Output Build (`npm run build:pages`):** PASS (`dist/_routes.json` generated without `dist/index.html`, `tsc --noEmit` `0` errors)
- **Wrangler Functions Compilation (`npx wrangler pages functions build functions`):** PASS (`wrangler@4.175.0`)
- **Automated Test Suite (`npm test` / `vitest run`):** PASS (`9 / 9` suites, `71 / 71` tests):
  - `tests/crypto.test.ts` (`5`)
  - `tests/d1.test.ts` (`5`)
  - `tests/r2.test.ts` (`4`)
  - `tests/transport.test.ts` (`28`)
  - `tests/index.test.ts` (`6`)
  - `tests/server.test.ts` (`5`)
  - `tests/oauth.test.ts` (`5`)
  - `tests/admin.test.ts` (`3`)
  - `tests/cf-pages.test.ts` (`10`)
- **Runtime Hygiene:** Zero `node:*` built-in imports in `src/` or `functions/`; `README.md` + `MANIFEST.md` verified in every folder under `notes/`, `project/`, `docs/`.
