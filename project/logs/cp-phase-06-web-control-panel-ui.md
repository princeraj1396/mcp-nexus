# CP-Phase-06 Log — Compact Web Control Panel UI (`/admin`)

- **Phase:** `CP-Phase-06`
- **Date:** `2026-12-17`
- **Status:** `COMPLETED`
- **Scope Lock Files:** `src/admin/ui.ts` (created), `src/index.ts` (modified)

---

## 1. What Was Implemented

1. **Self-Contained Control Panel UI (`src/admin/ui.ts`):**
   - Exported `ADMIN_PANEL_CSP` (`default-src 'self'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; base-uri 'none'; form-action 'self'`) and `renderAdminPanelHtml()`.
   - Built a zero-CDN, single-document HTML/CSS/JS control panel using strict DOM node construction + `.textContent` for every user/server string (zero `innerHTML` with untrusted values).
   - Implemented **Auth Gate Views**: Loading (`#loading-view`), First-run Setup (`#setup-view`), Sign In (`#login-view`), and Unconfigured notice (`#unconfigured-view`), with automatic redirect back to Login on `401` during any action.
   - Implemented **Workspace Shell (`#dashboard-view`)**:
     - Left Group sidebar (`#sidebar-groups`) with server counts and mobile horizontal selector (`#mobile-groups`).
     - Clean topbar (`All MCPs` / `Groups / <name>`, `+ Add MCP` primary action, mobile-only `Logs` and `Sign Out`).
     - Master Gateway URL bar supporting `Streamable HTTP` (`/mcp`) and `SSE` (`/sse`) protocol toggle, default masked URL display (`Show URL` / `Hide URL`), and clipboard copy.
     - Unboxed summary row (`Servers`, `Groups`, `Cached Tools`, `OAuth Pending`) and filter toolbar (debounced search `q` + auth filter `All` / `No Auth` / `Bearer` / `OAuth 2.0`).
     - Fixed-track desktop table rows (`minmax(220px, 1fr) 110px 160px 135px 275px`) and stacked mobile cards with row actions (`Test`, `Authorize`/`Re-Auth`, `Tools`, `Edit`, `Delete`).
   - Implemented **Add / Edit Server Modal (`#server-modal-backdrop`)** supporting all 3 authentication modes (`none`, `bearer`, `oauth2` Authorization Code PKCE `S256` & Client Credentials), copyable `/api/oauth/callback` URL, group autocomplete suggestions (`<datalist>`), and secret-preservation hints when editing existing servers.
   - Implemented **In-DOM Delete Modal (`#delete-modal-backdrop`)** (no `window.alert`/`window.confirm`) and **Slide-Over Inspector Drawer (`#drawer-backdrop`)** showing cached tool JSON schemas (`Tools` tab) and recent execution logs with chunked `Inspect R2 Output` (`4000`-char pagination), `Escape` / backdrop close, and `postMessage` OAuth completion listener.

2. **Admin & Root Browser Routing (`src/index.ts`):**
   - Mounted `GET /admin` setting `Content-Security-Policy: ADMIN_PANEL_CSP` and returning `renderAdminPanelHtml()`.
   - Mounted `GET /` checking `Accept`: requests with `text/html` receive `302` redirect to `/admin`; API/non-HTML clients preserve stealth `404 { error: "Not found" }`.

---

## 2. Post-Patch Scope-Lock Audit & UI Critique Fixes

During post-patch review and headless Chromium visual verification (`1440x900` desktop & `390x844` mobile), five visual/browser defects were caught and fixed inside `src/admin/ui.ts`:
1. Fixed Chromium HTML5 RegExp `/v` flag syntax error on `<input id="srv-alias" pattern="...">` by escaping the hyphen (`[A-Za-z0-9_\\-]+` -> `\-`).
2. Fixed desktop `.server-row` column shift between header and rows with variable action counts by replacing trailing `auto` grid track with fixed `275px`.
3. Fixed `.modal` vertical compactness (`max-width: 600px`, 2-column OAuth `Authorization URL` + `Token URL`, tighter field rhythm) so the full OAuth 2.0 modal including `Cancel` and `Save Server` renders without clipping at `1440x900`.
4. Fixed mobile (`390px`) `.gateway-bar` overlap by stacking `.gateway-bar` vertically, widening `.gateway-url-box` to `100%`, and laying out `Show URL` / `Copy URL` in a 2-column grid.
5. Capped concurrent toast notifications to 2 (`while (region.children.length >= 2)`).

---

## 3. Scope-Lock & Verification Proof

- **Scope Lock Check:** **PASS** — Strictly `src/admin/ui.ts` and `src/index.ts` modified. Zero changes to `src/server.ts`, `src/proxy/*`, `src/storage/*`, `src/utils/crypto.ts`, `server.ts`, `tests/**`, or `docs/**`.
- **Checks Executed After Final Edit:**
  - `compile_applet` (`vite build`): **PASS** (`0` errors)
  - `lint_applet` (`tsc --noEmit`): **PASS** (`0` errors)
  - `npm test` (`vitest run`): **PASS** (`6/6` files, `50/50` tests)
  - Zero Node.js built-ins grep in `src/`: **PASS**
  - Headless Chromium Playwright verification (`1440x900` & `390x844`): **PASS** (`0` console errors, `0` horizontal overflow on desktop & mobile, `/` -> `/admin` redirect, setup flow, Add/Edit/Delete across No-Auth/Bearer/OAuth 2.0, group/auth/search filters, Inspector drawer, and `Escape` close).
  - Dev server restarted via `restart_dev_server` to restore clean initial first-run state.
