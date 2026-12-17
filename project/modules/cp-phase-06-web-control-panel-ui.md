# CP-Phase-06 Module Anatomy — `src/admin/ui.ts` & `/admin` Gateway Mount

- **Phase:** `CP-Phase-06`
- **Last Updated:** `2026-12-17`
- **Covered Files:**
  - `src/admin/ui.ts` (New)
  - `src/index.ts` (`GET /admin` and `GET /` mount)

---

## 1. `src/admin/ui.ts`

### Exported Constants & Functions

- **`ADMIN_PANEL_CSP`**: `string`
  - Strict Content-Security-Policy applied to `/admin`:
    `default-src 'self'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; base-uri 'none'; form-action 'self'`
- **`renderAdminPanelHtml()`**: `string`
  - Returns the complete self-contained HTML document for the Control Panel (zero external network fetches or CDN scripts/styles).

### Client-Side Architecture (Embedded IIFE)

- **State Object (`state`):**
  - Tracks `overview`, `servers`, `groups`, `selectedGroup`, `authFilter`, `searchQuery`, `gatewayProtocol` (`"mcp"` | `"sse"`), `showSecretUrl`, `modalMode`, `editingAlias`, `modalAuthType`, `deleteTargetAlias`, `drawerTab`, `drawerAlias`, `r2Preview`.
- **Safe HTTP & Auth Helpers:**
  - `apiFetch(url, options)`: Sends `credentials: "same-origin"`, auto-switches to `#login-view` on HTTP `401` with a clear session-expiry banner, and extracts structured JSON error messages (`error` + `details`).
  - `bootstrap()`: Calls `GET /api/admin/session` and selects `#setup-view`, `#unconfigured-view`, `#login-view`, or `#dashboard-view`.
- **Rendering Functions (XSS-Safe via `createElement` + `.textContent`):**
  - `loadDashboard()` & `renderDashboard()`: Fetches `/api/admin/overview` and filtered `/api/admin/servers`, updates summary counts (`stat-servers`, `stat-groups`, `stat-tools`, `stat-oauth`) and workspace breadcrumb.
  - `renderGatewayBar()` & `maskUrl(rawUrl)`: Displays `/mcp` or `/sse` Master Gateway URL masked by default (`••••••••`) with `Show URL`/`Hide URL` and clipboard copy.
  - `renderGroupNavigation()` & `renderGroupDatalist()`: Populates desktop left sidebar (`#sidebar-groups`), mobile horizontal switcher (`#mobile-groups`), and form `<datalist>` suggestions.
  - `renderServersList()` & `getAuthStatusText(srv)`: Renders fixed-column desktop grid rows / mobile stacked cards with clear unboxed status text (`No auth`, `Bearer configured`, `OAuth 2.0 connected/pending/expired`) and `Test`, `Authorize`/`Re-Auth`, `Tools`, `Edit`, `Delete` buttons.
- **Interactive Workflows & Modals:**
  - `openServerModal(mode, srv)` / `setModalAuthMode(mode)` / `updateOAuthGrantVisibility()`: Supports `none`, `bearer`, and `oauth2` (`authorization_code` PKCE `S256` & `client_credentials`), hides irrelevant fields cleanly, displays `/api/oauth/callback` for provider setup, and keeps blank credential fields non-destructive during edits.
  - `handleTestServer(alias, btn)`: Triggers `POST /api/admin/servers/:alias/test` and refreshes cached tools.
  - `handleStartOAuth(alias, btn)`: Calls `POST /api/admin/servers/:alias/oauth/start`; handles immediate `client_credentials` completion or opens consent window with fallback `#oauth-fallback-banner` top-level link if popups are blocked, listening for same-origin `postMessage({ type: "mcp-nexus-oauth-complete" })`.
  - `openDeleteModal(alias)`: In-DOM deletion confirmation (`#delete-modal-backdrop`).
  - `openInspectorDrawer(tab, alias)` / `renderToolsPane()` / `loadLogsPane()` / `loadR2Chunk(key, offset, parentItem)`: Slide-over drawer displaying cached JSON tool schemas, recent `execution_logs`, and paginated R2 outputs (`4000`-char chunks via `/api/admin/r2`), with `Escape` key and backdrop close handlers.
  - `showToast(msg, isError)`: Displays transient status notifications capped at 2 concurrent toasts.

---

## 2. `src/index.ts` (`/admin` & Root `/` Redirect)

- **`GET /admin`** (`src/index.ts:55-58`):
  - Attaches `Content-Security-Policy: ADMIN_PANEL_CSP` alongside global security headers (`X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`, `Cache-Control: no-store`) and returns `renderAdminPanelHtml()`. Contains zero secrets in HTML.
- **`GET /`** (`src/index.ts:61-67`):
  - Checks `Accept` request header: browser requests containing `text/html` receive a `302` redirect to `/admin`, while API/non-HTML callers receive `404 { error: "Not found" }` to preserve gateway stealth.
