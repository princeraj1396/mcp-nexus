# PFR-Patch-01 — `/admin/` Trailing-Slash Redirect, Pending-Bindings Detection & First-Run Browser Setup Redirect

- **Patch ID:** `PFR-Patch-01`
- **Date Completed:** `2026-12-17`
- **Triggered By:** Live Cloudflare Pages Build #1 screenshot & build log QA audit (`mcp-nexus.pages.dev`)
- **Strict Scope Lock:** Only `src/admin/auth.ts`, `src/admin/ui.ts`, `src/index.ts`, `tests/cf-pages.test.ts`, `docs/getting-started/installation.md`, `docs/help/troubleshooting.md`, `project/**`, and `notes/**` modified. Zero changes to `src/server.ts`, `src/admin/routes.ts`, `src/proxy/*`, `src/storage/*`, `src/utils/*`, `functions/*`, `scripts/*`, `server.ts`, `package.json`, `wrangler.toml`, or `schema.sql`.

---

## 1. Problems Identified & Resolved

1. **`/admin/` Trailing-Slash Bug (`src/index.ts`):**
   - Previously only `app.get("/admin", ...)` existed. Visiting `https://<host>/admin/` or `https://<host>/admin/*` fell through to `app.use("/:secret/*", ...)` (matching `secret = "admin"`), returning `500 {"error":"Server misconfigured"}` on Build #1 (when `SECRET_SLUG` was not yet attached) or `404 {"error":"Not found"}` afterward.
   - **Fix:** Added `app.get("/admin/", (c) => c.redirect("/admin", 302));` and `app.get("/admin/*", (c) => c.redirect("/admin", 302));` before `/:secret/*`.

2. **Build #1 Isolate Pending-Bindings Clarity (`src/admin/auth.ts`, `src/admin/ui.ts`):**
   - On the very first Cloudflare Dashboard Git build (Build #1), `cf-auto-setup` creates D1/R2 and writes secrets/bindings via `PATCH`, which Cloudflare Pages attaches starting on the **next** deployment (Retry / Build #2). Because Build #1's isolate has no `DB`, `ENCRYPTION_KEY`, `ADMIN_PASSWORD`, or `ALLOW_ADMIN_SETUP`, `/admin` previously displayed `"Admin Auth Not Configured"` with manual secret instructions.
   - **Fix:** Added `areBindingsPending(env)` in `src/admin/auth.ts` (`!env?.DB && !env?.ENCRYPTION_KEY?.trim() && !env?.ADMIN_PASSWORD?.trim()`). `handleAdminSession` emits `{ ..., bindingsPending: true }` **only** when `creds.mode === "unconfigured" && areBindingsPending(env)` (preserving the exact 4-key JSON contract in all other cases). `#unconfigured-view` in `src/admin/ui.ts` detects `session.bindingsPending` to show `"Cloudflare Bindings Pending"`, explain the one-time `"Retry deployment"` step, and offer a `"Check Status Again"` button (`#unconfigured-retry-btn`).

3. **Browser Any-URL Redirect During Pending Admin Setup (`src/index.ts`, `src/admin/auth.ts`):**
   - While admin setup is still pending (`creds.mode === "setup_required"` OR Build #1 bindings pending), visiting arbitrary paths in a web browser (such as `/setup`, `/dashboard`, or `/wrong/path`) returned `404`/`500` instead of guiding the user to `/admin`.
   - **Fix:** Exported `isAdminSetupPending(env)` from `src/admin/auth.ts` and added `isBrowserHtmlNavigation(c)` in `src/index.ts` (`GET`/`HEAD` requests carrying `Accept: text/html` outside `/admin`, `/health`, and `/api/*`). Inside `app.use("/:secret/*", ...)` (when `SECRET_SLUG` is missing or mismatched) and `app.notFound`, browser HTML navigations redirect `302 -> /admin` while setup is pending. Non-HTML API/MCP clients and post-setup unknown paths strictly preserve stealth `404`/`500` JSON responses.

---

## 2. Verification

- Added regression test in `tests/cf-pages.test.ts` (`10` tests in file; `71` tests total across `9` suites).
- Verified `npm run build:pages`, `npm test`, `compile_applet`, `lint_applet` (`tsc --noEmit`), zero `node:*` imports in `src/` and `functions/`, and `README.md`/`MANIFEST.md` completeness across `notes/`, `project/`, and `docs/`.
