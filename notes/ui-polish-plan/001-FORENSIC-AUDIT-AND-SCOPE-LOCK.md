# 001 — UI Forensic Audit, Code Proofs & Exact Scope Locks

- **Target File:** `src/admin/ui.ts` (Web Control Panel served at `GET /admin`)
- **Initiative:** `UI-Polish` (`UIP`)
- **Anchored Baseline:** `BASELINE-08` (`notes/BASELINE/08_UI_POLISH_PRE_UPGRADE_BASELINE_FREEZE.md`)
- **Governing Constraints:** `AGENTS.md`, `ADMIN_PANEL_CSP`, and Frontend Design Constitution (`skills/system_skills/frontend_design/SKILL.md`)

---

## 1. Strict Scope Lock Definition

| Boundary | Policy | Verification Rule |
| --- | --- | --- |
| **Allowed File** | `src/admin/ui.ts` ONLY | No other file in `src/**`, `functions/**`, `scripts/**`, or root may be edited during this initiative. |
| **API Endpoints** | Strictly Read-Only & Untouched | All existing endpoints (`/api/admin/overview`, `/api/admin/servers`, `/api/admin/logs`, `/api/admin/r2`, `/api/admin/session`, `/api/admin/setup`, `/api/admin/login`, `/api/admin/logout`, `/api/oauth/callback`) must continue to be consumed identically. |
| **CSP Integrity** | Zero External Assets | `ADMIN_PANEL_CSP` (`default-src 'self'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; base-uri 'none'; form-action 'self'`). Zero external fonts, zero external icon packs, zero external scripts. All icons must be inline SVG strings. |
| **Runtime Portability** | Edge & Node Parity | Must render cleanly on Cloudflare Pages (`functions/[[path]].ts`), Cloudflare Workers (`src/index.ts`), and Node.js (`server.ts`). |
| **Test Integrity** | 100% Pass Rate | All 78 tests across 9 Vitest suites must remain passing (`npm test`). |

---

## 2. Forensic Code Audit & Code Block Proofs

### Finding UIP-01: Hardcoded Light-Mode CSS Variables (No Dark Mode)
- **Exact Code Location:** `src/admin/ui.ts:14-35`
```css
    :root {
      --bg: #f8fafc;
      --surface: #ffffff;
      --surface-subtle: #f1f5f9;
      --border: #e2e8f0;
      --border-strong: #cbd5e1;
      --text: #0f172a;
      --text-secondary: #475569;
      --text-muted: #64748b;
      --accent: #2563eb;
      --accent-hover: #1d4ed8;
      --accent-tint: #eff6ff;
      --success: #15803d;
      --warn: #b45309;
      --danger: #b91c1c;
      --danger-hover: #991b1b;
      --danger-tint: #fef2f2;
      --radius: 10px;
      --radius-sm: 7px;
      --font-sans: 'Plus Jakarta Sans', 'Manrope', ui-sans-serif, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
      --font-mono: 'JetBrains Mono', ui-monospace, 'SFMono-Regular', Menlo, Consolas, monospace;
    }
```
- **Forensic Defect:** The entire visual palette is locked to stark light mode. When developers connect MCP servers using dark IDEs (Cursor, VS Code, Windsurf), navigating to `/admin` causes extreme visual glare. There is no `[data-theme="dark"]` attribute or `@media (prefers-color-scheme: dark)` definition.

---

### Finding UIP-02: Utilitarian Gateway Connection Bar & Missing Client Guidance
- **Exact Code Location:** `src/admin/ui.ts:378-455` and lines `920-933`
```html
        <section class="gateway-bar" aria-label="Master MCP endpoint">
          <div class="gateway-info">
            <span class="gateway-label">Master Gateway URL</span>
            <div class="segmented" role="tablist" aria-label="Endpoint protocol">
              <button id="gw-tab-mcp" class="seg-btn active" type="button">Streamable HTTP</button>
              <button id="gw-tab-sse" class="seg-btn" type="button">SSE</button>
            </div>
            <code id="gateway-url-display" class="gateway-url-box">—</code>
          </div>
          <div class="gateway-actions">
            <button id="toggle-secret-btn" class="btn btn-sm" type="button">Show URL</button>
            <button id="copy-gateway-btn" class="btn btn-sm" type="button">Copy URL</button>
          </div>
        </section>
```
- **Forensic Defect:**
  1. The URL box wraps awkwardly on viewport widths between $860\text{px}$ and $1080\text{px}$.
  2. The copy button only fires a distant bottom-right toast (`src/admin/ui.ts:1929-1935`), giving zero localized button feedback (like an animated "Copied! ✓" state).
  3. Lacks client compatibility tags (`Claude Desktop`, `Cursor`, `Windsurf`, `Cline`) which help new users understand what to do with the URL.

---

### Finding UIP-03: Plain Single-Line Text Metric Strip (No KPI Cards)
- **Exact Code Location:** `src/admin/ui.ts:457-471` and lines `940-948`
```html
        <div class="summary-row tabular">
          <span class="summary-item"><strong id="stat-servers">0</strong> Servers</span>
          <span aria-hidden="true">·</span>
          <span class="summary-item"><strong id="stat-groups">0</strong> Groups</span>
          <span aria-hidden="true">·</span>
          <span class="summary-item"><strong id="stat-tools">0</strong> Cached Tools</span>
          <span aria-hidden="true">·</span>
          <span class="summary-item"><strong id="stat-oauth">0</strong> OAuth Pending</span>
        </div>
```
- **Forensic Defect:** The metrics row is formatted as a single line of text with middle dots. While it conforms to zero-pill rules, it lacks the structured executive hierarchy of a developer console. It does not provide distinct clickable or visual focus for key numbers.

---

### Finding UIP-04: Action Button Overcrowding in Server Table Rows
- **Exact Code Location:** `src/admin/ui.ts:505-513` and lines `1446-1493`
```javascript
          var colActions = document.createElement("div");
          colActions.className = "row-actions";

          var testBtn = document.createElement("button");
          testBtn.type = "button";
          testBtn.className = "btn btn-ghost btn-sm";
          testBtn.textContent = "Test";
          testBtn.addEventListener("click", function () { handleTestServer(srv.alias, testBtn); });
          colActions.appendChild(testBtn);

          if (srv.auth_type === "oauth2") {
            var authBtn = document.createElement("button");
            authBtn.type = "button";
            authBtn.className = "btn btn-ghost btn-sm";
            authBtn.textContent = srv.oauth_status === "connected" ? "Re-Auth" : "Authorize";
            authBtn.addEventListener("click", function () { handleStartOAuth(srv.alias, authBtn); });
            colActions.appendChild(authBtn);
          }

          var toolsBtn = document.createElement("button"); ...
          var editBtn = document.createElement("button"); ...
          var delBtn = document.createElement("button"); ...
```
- **Forensic Defect:** Every server row displays up to 5 adjacent text buttons (`Test`, `Authorize`/`Re-Auth`, `Tools`, `Edit`, `Delete`) taking up `275px` in a fixed grid column. On screens under $1200\text{px}$, these buttons compress and compete visually. There is no clear primary vs. secondary action distinction.

---

### Finding UIP-05: Raw Text Status Indicators (Color-Only Signaling Risk)
- **Exact Code Location:** `src/admin/ui.ts:575-578` and lines `1368-1378`
```javascript
      function getAuthStatusText(srv) {
        if (srv.auth_type === "bearer") {
          return { text: srv.has_auth ? "Bearer configured" : "Bearer missing", cls: srv.has_auth ? "status-ok" : "status-warn" };
        }
        if (srv.auth_type === "oauth2") {
          if (srv.oauth_status === "connected") return { text: "OAuth 2.0 connected", cls: "status-ok" };
          if (srv.oauth_status === "expired") return { text: "OAuth 2.0 expired", cls: "status-danger" };
          return { text: "OAuth 2.0 pending", cls: "status-warn" };
        }
        return { text: "No auth", cls: "status-muted" };
      }
```
- **Forensic Defect:** While the text labels differ, the visual treatment is plain colored text without a subtle indicator dot or high-craft semantic tag. This violates §1.F of the Frontend Design Constitution which requires pairing status indicators with structured visual badges.

---

### Finding UIP-06: Raw Schema Inspector & Missing JSON Copy Affordances
- **Exact Code Location:** `src/admin/ui.ts:712-723` and lines `1694-1698`
```javascript
          var pre = document.createElement("pre");
          pre.className = "schema-pre";
          pre.textContent = JSON.stringify(tool.inputSchema || {}, null, 2);
          item.appendChild(pre);
```
- **Forensic Defect:** The tools inspector renders raw `<pre>` blocks without syntax contrast or a one-click copy button for individual tool schemas or tool names. When inspecting tools with large input schemas, scanning is cumbersome.

---

### Finding UIP-07: Utilitarian Auth Screens & Loading Placeholders
- **Exact Code Location:** `src/admin/ui.ts:836-842`
```html
  <main id="loading-view" class="auth-screen">
    <div class="auth-card">
      <h1 class="auth-brand">mcp-nexus</h1>
      <p class="auth-subtitle">Checking admin session…</p>
    </div>
  </main>
```
- **Forensic Defect:** The loading screen is a static card with plain text. It lacks a refined spinner or skeleton pulse animation, making cold-start loads feel unpolished.
