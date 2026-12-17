# Module Breakdown — `PFR-Patch-01` (`/admin/` Redirect, Pending-Bindings Detection & Browser Setup Routing)

- **Patch:** `PFR-Patch-01`
- **Last Updated:** `2026-12-17`

---

## 1. `src/admin/auth.ts`

- **`areBindingsPending(env: Env): boolean`** (private helper): Returns `true` strictly when `!env?.DB && !env?.ENCRYPTION_KEY?.trim() && !env?.ADMIN_PASSWORD?.trim()` (Build #1 Cloudflare Dashboard isolate before first deployment retry attaches bindings/secrets).
- **`isAdminSetupPending(env: Env): Promise<boolean>`** (exported): Resolves `getConfiguredAdminCredentials(env)` and returns `true` when `creds.mode === "setup_required"` OR (`creds.mode === "unconfigured" && areBindingsPending(env)`). Used by `src/index.ts` to decide whether browser HTML 404/secret-mismatch navigations should redirect to `/admin`.
- **`handleAdminSession(c)`** (updated): Conditionally appends `bindingsPending: true` to the JSON payload only when `creds.mode === "unconfigured" && areBindingsPending(c.env)`, keeping existing 4-key session JSON payloads intact for all configured/setup-required/Node-unconfigured states.

---

## 2. `src/admin/ui.ts`

- **`#unconfigured-view` (`renderAdminPanelHtml()`):** Added `id="unconfigured-title"`, `id="unconfigured-subtitle"`, and hidden button `button#unconfigured-retry-btn` (`Check Status Again`).
- **`bootstrap()`:** When `!session.configured && session.bindingsPending`, switches `#unconfigured-view` copy to `"Cloudflare Bindings Pending"` with one-time `Retry deployment` instructions and reveals `#unconfigured-retry-btn`; otherwise renders the standard `"Admin Auth Not Configured"` copy and keeps `#unconfigured-retry-btn` hidden.
- **Event listener:** `#unconfigured-retry-btn` click triggers `void bootstrap()`.

---

## 3. `src/index.ts`

- **`isBrowserHtmlNavigation(c): boolean`** (private helper): Returns `true` only for `GET`/`HEAD` requests whose `Accept` header contains `text/html` and whose `c.req.path` is neither `/admin`, `/health`, nor `/api/*`.
- **Routes:**
  - Added `app.get("/admin/", ...)` and `app.get("/admin/*", ...)` redirecting `302 -> /admin` directly before `app.use("/:secret/*", ...)`.
  - Updated `app.use("/:secret/*", ...)` (missing `SECRET_SLUG` and mismatched `:secret` branches) and `app.notFound(...)` to redirect `302 -> /admin` when `isBrowserHtmlNavigation(c) && (await isAdminSetupPending(c.env))`, preserving exact `500`/`404` stealth JSON responses for all non-HTML clients and post-setup requests.

---

## 4. `tests/cf-pages.test.ts`

- Added regression test `"redirects /admin/ and any-URL browser navigation to /admin while setup or Build #1 bindings are pending, preserving API stealth"` covering Build #1 pending bindings, `ALLOW_ADMIN_SETUP=true` pre-setup any-URL browser redirects, non-HTML stealth `500`/`404`/`401` guarantees, post-setup stealth `404` restoration, `/admin/` redirects, and conditional `bindingsPending` omission.
