# 004 — Error Handling Inventory & Hardening Matrix (`mcp-nexus` Cloudflare Pages + Auto-Setup)

- **Baseline Reference:** `BASELINE-03` (`notes/BASELINE/03_CONTROL_PANEL_BASELINE_FREEZE.md`)
- **Last Updated:** `2026-12-17`

---

## 1. Existing Error Handling Inherited & Active at `BASELINE-03`

| Module | Lines / Section | Error Condition | Current Handling |
| --- | --- | --- | --- |
| `src/index.ts` | `19-39`, `168-183` | Unknown route / unhandled exception / null-body status | Stealth `404 { error: "Not found" }`; `app.onError` redacts `SECRET_SLUG`, `ENCRYPTION_KEY`, `ADMIN_PASSWORD` and returns `500` with security headers |
| `src/index.ts` | `70-82`, `90-118` | Missing `SECRET_SLUG`, invalid secret path, `>1 MiB` payload | `500 Server misconfigured`, constant-time `404`, `413 Payload too large` |
| `src/admin/auth.ts` | `52-91`, `283-447` | Invalid login/setup body, CSRF cross-origin, brute-force (>10 fails/5m), missing/expired HMAC cookie | `400`, `403`, `429` + `Retry-After`, `401` + expired cookie clear, `409` duplicate setup |
| `src/proxy/transport.ts` | `24-362` | SSRF target, redirect loop/blocked hop, connect timeout (`12s`), dual-transport fail | Rejects pre-fetch, cancels redirect bodies, strips cross-origin `Authorization`, combines transport error messages |
| `src/proxy/oauth.ts` | All | SSRF OAuth URL, `12s` token stall, invalid/replayed `state`, missing consent, refresh fail | `validateRemoteMcpUrl` block, `AbortController`, one-time `consumeOAuthState`, redacts secrets, actionable `isError` message |
| `src/server.ts` | All 6 meta-tools | Zod error, alias conflict, missing R2 key, remote `isError` | Catches & redacts credentials before R2 offload & `execution_logs`, returns MCP `isError: true` |
| `src/storage/d1.ts` | `parseToolsCache`, `logToolExecution` | Corrupted JSON cache or audit insert failure | Falls back to `[]` / logs non-blocking error without failing caller |
| `src/storage/r2.ts` | `22-42`, `109-120` | Path traversal key, missing R2 object, `>10 MiB` object | Throws validated safe error; cancels stream body on `>10 MiB` |
| `server.ts` | `40-106`, `575-595` | Corrupt local snapshot JSON, write error, missing static `ENCRYPTION_KEY` | Starts clean with warning; logs write failure without crashing server |

---

## 2. New Error Scenarios & Planned Handling (`CFP-Phase-01` – `CFP-Phase-05`)

| ID | Target Module | Error Condition | Planned Handling & Response | Target Phase | Status |
| --- | --- | --- | --- | --- | --- |
| `CFP-EH-01` | `src/storage/d1.ts`, `src/admin/auth.ts` | Unmigrated D1 database missing `admin_config` table during `handleAdminSession` / `handleAdminLogin` | Catch `"no such table: admin_config"` gracefully in `getAdminConfig` -> fall back to `claimedCredentials` / `setup_required` instead of throwing HTTP `500` | `CFP-Phase-01` | `COMPLETED` |
| `CFP-EH-02` | `src/storage/d1.ts`, `src/admin/auth.ts` | Concurrent first-run `POST /api/admin/setup` race across two Cloudflare edge requests | Atomic `INSERT ... ON CONFLICT (id) DO NOTHING` check (`meta.changes === 0` or existing row) -> return `409` `{ error: "Admin account is already configured." }` without overwriting first admin | `CFP-Phase-01` | `COMPLETED` |
| `CFP-EH-03` | `functions/[[path]].ts` | Cloudflare Pages request missing `DB` or `STORAGE` binding on first unattached build | Surface safe misconfiguration error caught by `app.onError` without exposing env bindings or tokens | `CFP-Phase-02` | `COMPLETED` |
| `CFP-EH-04` | `scripts/cf-build-pages.mjs` | Stale `dist/index.html` left over from another build tool or missing `dist/` | Explicitly clean/overwrite `dist/` to contain only `_routes.json` & `.keep`; fail build if `dist/index.html` exists | `CFP-Phase-02` | `COMPLETED` |
| `CFP-EH-05` | `scripts/cf-auto-setup.mjs` | Missing `CLOUDFLARE_API_TOKEN` or `CLOUDFLARE_ACCOUNT_ID` (local dev or CI) | Print single informational skip line and exit `0` so local builds and CI tests never fail | `CFP-Phase-03` | `COMPLETED` |
| `CFP-EH-06` | `scripts/cf-auto-setup.mjs` | Partial Cloudflare credentials (only Token OR only Account ID provided), expired token (`401`/`403`), or API `429` rate limit | Fail loudly with exact missing var / Cloudflare API error code + permission hint (`D1:Edit`, `R2:Edit`, `Pages:Edit`) while **never echoing `CLOUDFLARE_API_TOKEN`**; retry transient `429`/`5xx` once with backoff | `CFP-Phase-03` | `COMPLETED` |
| `CFP-EH-07` | `scripts/cf-auto-setup.mjs` | Requested R2 bucket name already globally owned or quota reached (`409` / `10004`), or D1 schema statement SQL error | On `409` R2 check if bucket exists under own `account_id` (reuse if ours, fail clearly with custom `CF_R2_BUCKET_NAME` instruction if another account); halt build before deploy on SQL migration error | `CFP-Phase-03` | `COMPLETED` |
| `CFP-EH-08` | `scripts/cf-auto-setup.mjs` | Pages project (`CF_PAGES_PROJECT`) not yet created or created after build started; or existing `ENCRYPTION_KEY` present | If Pages project lookup returns `404`, either create project via API (`production_branch`) or emit `wrangler.pages.toml` with clear 1-step note; **strictly abort any write that would overwrite an existing non-empty `ENCRYPTION_KEY` or `SECRET_SLUG`** | `CFP-Phase-03` | `COMPLETED` |
| `CFP-EH-09` | `scripts/cf-auto-setup.mjs` | Secret exposure in CI/Pages build logs | Never `console.log` `CLOUDFLARE_API_TOKEN`, generated `SECRET_SLUG`, `ENCRYPTION_KEY`, or `ADMIN_PASSWORD`; upload secrets exclusively as Cloudflare `type: "secret_text"` | `CFP-Phase-03` | `COMPLETED` |
| `CFP-EH-10` | `scripts/cf-auto-setup.mjs` | Existing older D1 `mcp_servers` table lacking `CP-Phase-01` columns | Inspect `PRAGMA table_info(mcp_servers)` after `CREATE TABLE IF NOT EXISTS`; run idempotent `ALTER TABLE ADD COLUMN` only for missing columns | `CFP-Phase-03` | `COMPLETED` |
