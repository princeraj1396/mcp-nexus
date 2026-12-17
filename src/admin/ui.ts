// Self-contained Web Control Panel UI served at GET /admin

export const ADMIN_PANEL_CSP =
  "default-src 'self'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; base-uri 'none'; form-action 'self'";

export function renderAdminPanelHtml(): string {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>mcp-nexus — Gateway Control Panel</title>
  <style>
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

    *, *::before, *::after {
      box-sizing: border-box;
    }

    html, body {
      margin: 0;
      padding: 0;
      background: var(--bg);
      color: var(--text);
      font-family: var(--font-sans);
      font-size: 14px;
      line-height: 1.5;
      -webkit-font-smoothing: antialiased;
    }

    button, input, select, textarea {
      font: inherit;
      color: inherit;
    }

    button {
      cursor: pointer;
    }

    button:focus-visible,
    input:focus-visible,
    select:focus-visible,
    textarea:focus-visible,
    a:focus-visible {
      outline: 2px solid var(--accent);
      outline-offset: 2px;
    }

    .tabular {
      font-variant-numeric: tabular-nums;
    }

    .mono {
      font-family: var(--font-mono);
      font-variant-numeric: tabular-nums;
    }

    .hidden {
      display: none !important;
    }

    /* Buttons */
    .btn {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 6px;
      min-height: 38px;
      padding: 0 14px;
      border-radius: var(--radius-sm);
      border: 1px solid var(--border);
      background: var(--surface);
      color: var(--text);
      font-size: 13px;
      font-weight: 600;
      white-space: nowrap;
      flex-shrink: 0;
      transition: background-color 140ms cubic-bezier(0.16, 1, 0.3, 1), border-color 140ms cubic-bezier(0.16, 1, 0.3, 1), color 140ms;
    }

    .btn:hover:not(:disabled) {
      background: var(--surface-subtle);
      border-color: var(--border-strong);
    }

    .btn:disabled {
      opacity: 0.55;
      cursor: not-allowed;
    }

    .btn-primary {
      background: var(--accent);
      border-color: var(--accent);
      color: #ffffff;
    }

    .btn-primary:hover:not(:disabled) {
      background: var(--accent-hover);
      border-color: var(--accent-hover);
    }

    .btn-danger {
      background: var(--danger);
      border-color: var(--danger);
      color: #ffffff;
    }

    .btn-danger:hover:not(:disabled) {
      background: var(--danger-hover);
      border-color: var(--danger-hover);
    }

    .btn-ghost {
      background: transparent;
      border-color: transparent;
      color: var(--text-secondary);
      padding: 0 10px;
      min-height: 34px;
      font-size: 12.5px;
    }

    .btn-ghost:hover:not(:disabled) {
      background: var(--surface-subtle);
      color: var(--text);
    }

    .btn-sm {
      min-height: 32px;
      padding: 0 11px;
      font-size: 12.5px;
    }

    /* Form Controls */
    .field {
      display: flex;
      flex-direction: column;
      gap: 6px;
      margin-bottom: 14px;
    }

    .field-label {
      font-size: 12.5px;
      font-weight: 600;
      color: var(--text);
    }

    .field-hint {
      font-size: 12px;
      color: var(--text-muted);
    }

    .input, .select, .textarea {
      width: 100%;
      min-height: 40px;
      padding: 8px 12px;
      border-radius: var(--radius-sm);
      border: 1px solid var(--border-strong);
      background: var(--surface);
      color: var(--text);
      font-size: 13.5px;
    }

    .textarea {
      min-height: 72px;
      resize: vertical;
    }

    .grid-2 {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 12px;
    }

    /* Banners */
    .alert {
      padding: 10px 14px;
      border-radius: var(--radius-sm);
      border: 1px solid var(--border);
      background: var(--surface);
      font-size: 13px;
      line-height: 1.45;
      margin-bottom: 14px;
    }

    .alert-error {
      border-color: #fecaca;
      background: var(--danger-tint);
      color: var(--danger);
    }

    .alert-info {
      border-color: #bfdbfe;
      background: var(--accent-tint);
      color: #1e40af;
    }

    /* Auth Gate Layout */
    .auth-screen {
      min-height: 100vh;
      display: grid;
      place-items: center;
      padding: 24px 16px;
    }

    .auth-card {
      width: 100%;
      max-width: 410px;
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: 12px;
      padding: 28px;
    }

    .auth-brand {
      font-size: 20px;
      font-weight: 700;
      letter-spacing: -0.02em;
      margin: 0 0 4px;
    }

    .auth-subtitle {
      margin: 0 0 22px;
      font-size: 13.5px;
      color: var(--text-secondary);
    }

    /* Dashboard Shell */
    .app-shell {
      min-height: 100vh;
      display: grid;
      grid-template-columns: 244px minmax(0, 1fr);
    }

    .sidebar {
      background: var(--surface);
      border-right: 1px solid var(--border);
      padding: 18px 14px;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      gap: 20px;
    }

    .sidebar-brand {
      padding: 4px 10px 14px;
      border-bottom: 1px solid var(--border);
      font-size: 17px;
      font-weight: 700;
      letter-spacing: -0.02em;
      white-space: nowrap;
    }

    .nav-section-title {
      padding: 14px 10px 6px;
      font-size: 11.5px;
      font-weight: 600;
      color: var(--text-muted);
    }

    .group-nav {
      display: flex;
      flex-direction: column;
      gap: 3px;
    }

    .group-btn {
      width: 100%;
      min-height: 36px;
      padding: 0 10px;
      border-radius: var(--radius-sm);
      border: 1px solid transparent;
      background: transparent;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      font-size: 13.5px;
      font-weight: 500;
      color: var(--text-secondary);
      text-align: left;
      transition: background-color 140ms, color 140ms;
    }

    .group-btn:hover {
      background: var(--surface-subtle);
      color: var(--text);
    }

    .group-btn.active {
      background: var(--accent-tint);
      color: var(--accent);
      font-weight: 600;
    }

    .group-name {
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .sidebar-footer {
      border-top: 1px solid var(--border);
      padding-top: 14px;
      display: flex;
      flex-direction: column;
      gap: 8px;
    }

    .main-column {
      display: flex;
      flex-direction: column;
      min-width: 0;
    }

    .topbar {
      min-height: 60px;
      background: var(--surface);
      border-bottom: 1px solid var(--border);
      padding: 10px 24px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 16px;
    }

    .topbar-left {
      display: flex;
      align-items: center;
      gap: 10px;
      min-width: 0;
    }

    .breadcrumb {
      margin: 0;
      font-size: 16px;
      font-weight: 700;
      letter-spacing: -0.01em;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }

    .topbar-actions {
      display: flex;
      align-items: center;
      gap: 10px;
      flex-shrink: 0;
    }

    .workspace {
      padding: 20px 24px 36px;
      max-width: 1240px;
      width: 100%;
    }

    /* Gateway Connection Strip */
    .gateway-bar {
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: var(--radius);
      padding: 12px 16px;
      margin-bottom: 16px;
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
    }

    .gateway-info {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 10px;
      min-width: 0;
      flex: 1;
    }

    .gateway-label {
      font-size: 12.5px;
      font-weight: 600;
      color: var(--text-secondary);
      white-space: nowrap;
    }

    .segmented {
      display: inline-flex;
      align-items: center;
      padding: 3px;
      border-radius: var(--radius-sm);
      background: var(--surface-subtle);
      border: 1px solid var(--border);
      gap: 2px;
    }

    .seg-btn {
      min-height: 28px;
      padding: 0 10px;
      border: none;
      border-radius: 5px;
      background: transparent;
      color: var(--text-secondary);
      font-size: 12.5px;
      font-weight: 600;
      white-space: nowrap;
    }

    .seg-btn.active {
      background: var(--surface);
      color: var(--text);
      box-shadow: 0 1px 2px rgba(15, 23, 42, 0.06);
    }

    .gateway-url-box {
      font-family: var(--font-mono);
      font-size: 12.5px;
      color: var(--text);
      background: var(--surface-subtle);
      border: 1px solid var(--border);
      border-radius: 6px;
      padding: 6px 10px;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      max-width: 460px;
    }

    .gateway-actions {
      display: flex;
      align-items: center;
      gap: 8px;
      flex-shrink: 0;
    }

    /* Summary Strip */
    .summary-row {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 20px;
      padding: 0 2px 14px;
      font-size: 13px;
      color: var(--text-secondary);
    }

    .summary-item strong {
      color: var(--text);
      font-weight: 700;
    }

    /* Mobile Group Selector */
    .mobile-groups {
      display: none;
      gap: 6px;
      overflow-x: auto;
      padding-bottom: 12px;
      margin-bottom: 6px;
    }

    /* Filter Toolbar */
    .toolbar {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      margin-bottom: 14px;
    }

    .search-wrap {
      flex: 1;
      min-width: 220px;
      max-width: 380px;
    }

    /* Server Table / List */
    .panel-box {
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: var(--radius);
      overflow: hidden;
    }

    .server-row {
      display: grid;
      grid-template-columns: minmax(220px, 1fr) 110px 160px 135px 275px;
      align-items: center;
      gap: 14px;
      padding: 13px 16px;
      border-bottom: 1px solid var(--border);
      transition: background-color 120ms;
    }

    .server-row:last-child {
      border-bottom: none;
    }

    .server-row:hover {
      background: #fafbfd;
    }

    .server-head {
      background: var(--surface-subtle);
      font-size: 12px;
      font-weight: 600;
      color: var(--text-secondary);
      padding: 9px 16px;
    }

    .server-head:hover {
      background: var(--surface-subtle);
    }

    .srv-primary {
      min-width: 0;
    }

    .srv-alias {
      font-size: 14px;
      font-weight: 700;
      color: var(--text);
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }

    .srv-url {
      font-family: var(--font-mono);
      font-size: 12px;
      color: var(--text-muted);
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
      margin-top: 2px;
    }

    .srv-desc {
      font-size: 12.5px;
      color: var(--text-secondary);
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
      margin-top: 2px;
    }

    .srv-meta {
      font-size: 13px;
      color: var(--text-secondary);
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }

    .status-ok { color: var(--success); font-weight: 600; }
    .status-warn { color: var(--warn); font-weight: 600; }
    .status-danger { color: var(--danger); font-weight: 600; }
    .status-muted { color: var(--text-secondary); font-weight: 500; }

    .row-actions {
      display: flex;
      align-items: center;
      justify-content: flex-end;
      gap: 4px;
      flex-wrap: nowrap;
    }

    .empty-state {
      padding: 44px 20px;
      text-align: center;
    }

    .empty-title {
      margin: 0 0 6px;
      font-size: 15px;
      font-weight: 700;
    }

    .empty-desc {
      margin: 0 0 18px;
      font-size: 13.5px;
      color: var(--text-secondary);
    }

    /* Modals & Slide-over Drawer */
    .backdrop {
      position: fixed;
      inset: 0;
      background: rgba(15, 23, 42, 0.45);
      display: grid;
      place-items: center;
      padding: 16px;
      z-index: 50;
      overflow-y: auto;
    }

    .modal {
      width: 100%;
      max-width: 600px;
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: 12px;
      padding: 18px 22px;
      max-height: 92vh;
      overflow-y: auto;
    }

    .modal .field {
      margin-bottom: 9px;
      gap: 4px;
    }

    .modal .input,
    .modal .select {
      min-height: 36px;
      padding: 6px 10px;
    }

    .modal-sm {
      max-width: 420px;
    }

    .modal-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      margin-bottom: 12px;
      padding-bottom: 10px;
      border-bottom: 1px solid var(--border);
    }

    .modal-title {
      margin: 0;
      font-size: 16px;
      font-weight: 700;
    }

    .modal-footer {
      display: flex;
      align-items: center;
      justify-content: flex-end;
      gap: 10px;
      margin-top: 12px;
      padding-top: 12px;
      border-top: 1px solid var(--border);
    }

    .drawer-backdrop {
      position: fixed;
      inset: 0;
      background: rgba(15, 23, 42, 0.4);
      display: flex;
      justify-content: flex-end;
      z-index: 55;
    }

    .drawer {
      width: 100%;
      max-width: 580px;
      height: 100%;
      background: var(--surface);
      border-left: 1px solid var(--border);
      display: flex;
      flex-direction: column;
    }

    .drawer-head {
      padding: 16px 20px;
      border-bottom: 1px solid var(--border);
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
    }

    .drawer-body {
      padding: 16px 20px 28px;
      overflow-y: auto;
      flex: 1;
    }

    .tool-item, .log-item {
      padding: 12px 0;
      border-bottom: 1px solid var(--border);
    }

    .tool-item:last-child, .log-item:last-child {
      border-bottom: none;
    }

    .schema-pre {
      margin: 8px 0 0;
      padding: 10px;
      border-radius: 6px;
      background: var(--surface-subtle);
      border: 1px solid var(--border);
      font-family: var(--font-mono);
      font-size: 12px;
      overflow-x: auto;
      white-space: pre-wrap;
      word-break: break-word;
    }

    .check-row {
      display: flex;
      align-items: center;
      gap: 8px;
      font-size: 13px;
      color: var(--text-secondary);
      margin-top: 6px;
    }

    .callback-copy {
      display: flex;
      gap: 8px;
      align-items: center;
    }

    .toast-region {
      position: fixed;
      bottom: 18px;
      right: 18px;
      z-index: 70;
      display: flex;
      flex-direction: column;
      gap: 8px;
      max-width: 380px;
    }

    .toast {
      background: var(--text);
      color: #ffffff;
      padding: 10px 14px;
      border-radius: var(--radius-sm);
      font-size: 13px;
      font-weight: 500;
    }

    .toast.error {
      background: var(--danger);
    }

    .mobile-only {
      display: none;
    }

    @media (max-width: 960px) {
      .mobile-only {
        display: inline-flex;
      }
      .app-shell {
        grid-template-columns: 1fr;
      }
      .sidebar {
        display: none;
      }
      .mobile-groups {
        display: flex;
      }
      .server-head {
        display: none;
      }
      .server-row {
        grid-template-columns: 1fr;
        gap: 8px;
      }
      .row-actions {
        justify-content: flex-start;
        flex-wrap: wrap;
      }
      .topbar {
        padding: 10px 16px;
      }
      .workspace {
        padding: 16px;
      }
      .gateway-bar {
        flex-direction: column;
        align-items: stretch;
      }
      .gateway-info {
        width: 100%;
      }
      .gateway-url-box {
        max-width: 100%;
        width: 100%;
      }
      .gateway-actions {
        width: 100%;
        display: grid;
        grid-template-columns: 1fr 1fr;
      }
      .summary-row {
        gap: 8px 14px;
      }
      .grid-2 {
        grid-template-columns: 1fr;
      }
      .btn {
        min-height: 44px;
      }
      .btn-sm {
        min-height: 40px;
      }
    }

    @media (prefers-reduced-motion: reduce) {
      *, *::before, *::after {
        transition: none !important;
      }
    }
  </style>
</head>
<body>
  <!-- Loading State -->
  <main id="loading-view" class="auth-screen">
    <div class="auth-card">
      <h1 class="auth-brand">mcp-nexus</h1>
      <p class="auth-subtitle">Checking admin session…</p>
    </div>
  </main>

  <!-- First-Run Setup View -->
  <main id="setup-view" class="auth-screen hidden">
    <form id="setup-form" class="auth-card">
      <h1 class="auth-brand">mcp-nexus Setup</h1>
      <p class="auth-subtitle">Create your personal administrator account for the gateway control panel.</p>
      <div id="setup-error" class="alert alert-error hidden"></div>
      <div class="field">
        <label class="field-label" for="setup-username">Username</label>
        <input id="setup-username" class="input" type="text" value="admin" required autocomplete="username" />
      </div>
      <div class="field">
        <label class="field-label" for="setup-password">Password (min 8 characters)</label>
        <input id="setup-password" class="input" type="password" minlength="8" required autocomplete="new-password" />
      </div>
      <div class="field">
        <label class="field-label" for="setup-confirm">Confirm Password</label>
        <input id="setup-confirm" class="input" type="password" minlength="8" required autocomplete="new-password" />
      </div>
      <button id="setup-submit" class="btn btn-primary" type="submit" style="width: 100%">Create Admin Account</button>
    </form>
  </main>

  <!-- Login View -->
  <main id="login-view" class="auth-screen hidden">
    <form id="login-form" class="auth-card">
      <h1 class="auth-brand">mcp-nexus</h1>
      <p class="auth-subtitle">Sign in to manage connected MCP servers, groups, and credentials.</p>
      <div id="login-error" class="alert alert-error hidden"></div>
      <div class="field">
        <label class="field-label" for="login-username">Username</label>
        <input id="login-username" class="input" type="text" value="admin" required autocomplete="username" />
      </div>
      <div class="field">
        <label class="field-label" for="login-password">Password</label>
        <input id="login-password" class="input" type="password" required autocomplete="current-password" />
      </div>
      <button id="login-submit" class="btn btn-primary" type="submit" style="width: 100%">Sign In</button>
    </form>
  </main>

  <!-- Unconfigured Notice -->
  <main id="unconfigured-view" class="auth-screen hidden">
    <div class="auth-card">
      <h1 id="unconfigured-title" class="auth-brand">Admin Auth Not Configured</h1>
      <p id="unconfigured-subtitle" class="auth-subtitle">Set ADMIN_PASSWORD and ENCRYPTION_KEY in your environment secrets to unlock the Control Panel.</p>
      <button id="unconfigured-retry-btn" class="btn btn-primary hidden" type="button" style="width: 100%; margin-top: 12px">Check Status Again</button>
    </div>
  </main>

  <!-- Authenticated Control Panel -->
  <div id="dashboard-view" class="app-shell hidden">
    <aside class="sidebar" aria-label="Groups navigation">
      <div>
        <div class="sidebar-brand">mcp-nexus</div>
        <div class="nav-section-title">Groups</div>
        <nav id="sidebar-groups" class="group-nav"></nav>
      </div>
      <div class="sidebar-footer">
        <button id="open-logs-btn" class="btn" type="button">Activity &amp; R2 Logs</button>
        <button id="logout-btn" class="btn btn-ghost" type="button">Sign Out</button>
      </div>
    </aside>

    <div class="main-column">
      <header class="topbar">
        <div class="topbar-left">
          <h1 id="workspace-title" class="breadcrumb">All MCPs</h1>
        </div>
        <div class="topbar-actions">
          <button id="mobile-logs-btn" class="btn mobile-only" type="button">Logs</button>
          <button id="mobile-logout-btn" class="btn btn-ghost mobile-only" type="button">Sign Out</button>
          <button id="add-mcp-btn" class="btn btn-primary" type="button">+ Add MCP</button>
        </div>
      </header>

      <main class="workspace">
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

        <div id="oauth-fallback-banner" class="alert alert-info hidden">
          <span id="oauth-fallback-text">Popup blocked by browser. </span>
          <a id="oauth-fallback-link" href="#" target="_top" style="font-weight: 700; color: inherit;">Open Authorization Page</a>
        </div>

        <div class="summary-row tabular">
          <span class="summary-item"><strong id="stat-servers">0</strong> Servers</span>
          <span aria-hidden="true">·</span>
          <span class="summary-item"><strong id="stat-groups">0</strong> Groups</span>
          <span aria-hidden="true">·</span>
          <span class="summary-item"><strong id="stat-tools">0</strong> Cached Tools</span>
          <span aria-hidden="true">·</span>
          <span class="summary-item"><strong id="stat-oauth">0</strong> OAuth Pending</span>
        </div>

        <div id="mobile-groups" class="mobile-groups"></div>

        <div class="toolbar">
          <div class="search-wrap">
            <input id="search-input" class="input" type="search" placeholder="Search alias, group, URL, or tool…" aria-label="Search MCP servers" />
          </div>
          <div class="segmented" role="group" aria-label="Filter by authentication mode">
            <button class="seg-btn auth-filter active" data-auth="" type="button">All</button>
            <button class="seg-btn auth-filter" data-auth="none" type="button">No Auth</button>
            <button class="seg-btn auth-filter" data-auth="bearer" type="button">Bearer</button>
            <button class="seg-btn auth-filter" data-auth="oauth2" type="button">OAuth 2.0</button>
          </div>
        </div>

        <div id="dashboard-error" class="alert alert-error hidden"></div>

        <section class="panel-box" aria-label="Connected MCP servers">
          <div class="server-row server-head">
            <div>Server</div>
            <div>Group</div>
            <div>Authentication</div>
            <div>Transport &amp; Tools</div>
            <div style="text-align: right;">Actions</div>
          </div>
          <div id="servers-list"></div>
        </section>
      </main>
    </div>
  </div>

  <!-- Add / Edit Server Modal -->
  <div id="server-modal-backdrop" class="backdrop hidden" role="dialog" aria-modal="true" aria-labelledby="server-modal-title">
    <form id="server-form" class="modal">
      <div class="modal-head">
        <h2 id="server-modal-title" class="modal-title">Add MCP Server</h2>
        <button id="close-server-modal" class="btn btn-ghost btn-sm" type="button">Close</button>
      </div>
      <div id="modal-error" class="alert alert-error hidden"></div>

      <div class="grid-2">
        <div class="field">
          <label class="field-label" for="srv-alias">Alias</label>
          <input id="srv-alias" class="input" type="text" required pattern="[A-Za-z0-9_\\-]+" placeholder="github" />
        </div>
        <div class="field">
          <label class="field-label" for="srv-group">Group</label>
          <input id="srv-group" class="input" type="text" list="group-suggestions" placeholder="General" />
          <datalist id="group-suggestions"></datalist>
        </div>
      </div>

      <div class="field">
        <label class="field-label" for="srv-url">Remote MCP URL</label>
        <input id="srv-url" class="input mono" type="url" required placeholder="https://mcp.example.com/mcp" />
      </div>

      <div class="grid-2">
        <div class="field">
          <label class="field-label" for="srv-transport">Transport</label>
          <select id="srv-transport" class="select">
            <option value="auto">Auto (Streamable HTTP then SSE)</option>
            <option value="streamable-http">Streamable HTTP</option>
            <option value="sse">SSE</option>
          </select>
        </div>
        <div class="field">
          <label class="field-label" for="srv-desc">Description (optional)</label>
          <input id="srv-desc" class="input" type="text" maxlength="500" placeholder="Short purpose note" />
        </div>
      </div>

      <div class="field">
        <span class="field-label">Authentication Mode</span>
        <div class="segmented" style="align-self: flex-start;">
          <button id="auth-tab-none" class="seg-btn active" data-mode="none" type="button">No Auth</button>
          <button id="auth-tab-bearer" class="seg-btn" data-mode="bearer" type="button">Bearer / Header</button>
          <button id="auth-tab-oauth2" class="seg-btn" data-mode="oauth2" type="button">OAuth 2.0</button>
        </div>
      </div>

      <!-- Bearer Auth Fields -->
      <div id="bearer-section" class="hidden">
        <div class="field">
          <label class="field-label" for="srv-auth-header">Authorization Header</label>
          <input id="srv-auth-header" class="input mono" type="password" placeholder="Bearer sk-..." autocomplete="off" />
          <span id="bearer-edit-hint" class="field-hint hidden">Leave blank to keep the existing encrypted credential.</span>
        </div>
      </div>

      <!-- OAuth 2.0 Fields -->
      <div id="oauth-section" class="hidden">
        <div class="field">
          <label class="field-label" for="oauth-grant">Grant Type</label>
          <select id="oauth-grant" class="select">
            <option value="authorization_code">Authorization Code (PKCE S256)</option>
            <option value="client_credentials">Client Credentials (M2M)</option>
          </select>
        </div>
        <div class="grid-2">
          <div id="oauth-auth-url-field" class="field">
            <label class="field-label" for="oauth-auth-url">Authorization URL</label>
            <input id="oauth-auth-url" class="input mono" type="url" placeholder="https://provider.com/oauth/authorize" />
          </div>
          <div class="field">
            <label class="field-label" for="oauth-token-url">Token URL</label>
            <input id="oauth-token-url" class="input mono" type="url" placeholder="https://provider.com/oauth/token" />
          </div>
        </div>
        <div class="grid-2">
          <div class="field">
            <label class="field-label" for="oauth-client-id">Client ID</label>
            <input id="oauth-client-id" class="input mono" type="text" placeholder="client_id" autocomplete="off" />
          </div>
          <div class="field">
            <label class="field-label" for="oauth-client-secret">Client Secret (optional for PKCE)</label>
            <input id="oauth-client-secret" class="input mono" type="password" placeholder="Optional / leave unchanged" autocomplete="off" />
          </div>
        </div>
        <div class="field">
          <label class="field-label" for="oauth-scopes">Scopes (space-separated, optional)</label>
          <input id="oauth-scopes" class="input" type="text" placeholder="read write" />
        </div>
        <div id="oauth-callback-field" class="field">
          <span class="field-label">Redirect Callback URL (register in your OAuth app)</span>
          <div class="callback-copy">
            <input id="oauth-callback-display" class="input mono" type="text" readonly />
            <button id="copy-callback-btn" class="btn btn-sm" type="button">Copy</button>
          </div>
        </div>
      </div>

      <label class="check-row">
        <input id="srv-test-conn" type="checkbox" checked />
        <span id="srv-test-label">Test connection &amp; sync tools on save</span>
      </label>

      <div class="modal-footer">
        <button id="cancel-server-modal" class="btn" type="button">Cancel</button>
        <button id="save-server-btn" class="btn btn-primary" type="submit">Save Server</button>
      </div>
    </form>
  </div>

  <!-- Delete Confirmation Modal -->
  <div id="delete-modal-backdrop" class="backdrop hidden" role="dialog" aria-modal="true" aria-labelledby="delete-modal-title">
    <div class="modal modal-sm">
      <div class="modal-head">
        <h2 id="delete-modal-title" class="modal-title">Remove MCP Server</h2>
      </div>
      <p id="delete-confirm-text" style="margin: 0 0 16px; color: var(--text-secondary);"></p>
      <div class="modal-footer">
        <button id="cancel-delete-btn" class="btn" type="button">Cancel</button>
        <button id="confirm-delete-btn" class="btn btn-danger" type="button">Delete Server</button>
      </div>
    </div>
  </div>

  <!-- Slide-Over Tools & Logs Drawer -->
  <div id="drawer-backdrop" class="drawer-backdrop hidden" role="dialog" aria-modal="true" aria-labelledby="drawer-title">
    <div class="drawer">
      <div class="drawer-head">
        <div>
          <h2 id="drawer-title" class="modal-title">Inspector</h2>
          <div id="drawer-subtitle" class="field-hint"></div>
        </div>
        <button id="close-drawer-btn" class="btn btn-sm" type="button">Close</button>
      </div>
      <div class="drawer-body">
        <div class="segmented" style="margin-bottom: 16px;">
          <button id="drawer-tab-tools" class="seg-btn active" type="button">Tools</button>
          <button id="drawer-tab-logs" class="seg-btn" type="button">Execution Logs</button>
        </div>
        <div id="drawer-tools-pane"></div>
        <div id="drawer-logs-pane" class="hidden"></div>
      </div>
    </div>
  </div>

  <div id="toast-region" class="toast-region" aria-live="polite"></div>

  <script>
    (function () {
      "use strict";

      var state = {
        overview: null,
        servers: [],
        groups: [],
        selectedGroup: "",
        authFilter: "",
        searchQuery: "",
        gatewayProtocol: "mcp",
        showSecretUrl: false,
        modalMode: "create",
        editingAlias: null,
        modalAuthType: "none",
        deleteTargetAlias: null,
        drawerTab: "tools",
        drawerAlias: null,
        r2Preview: null
      };

      function el(id) {
        return document.getElementById(id);
      }

      function showToast(msg, isError) {
        var region = el("toast-region");
        while (region.children.length >= 2) {
          region.removeChild(region.firstChild);
        }
        var node = document.createElement("div");
        node.className = isError ? "toast error" : "toast";
        node.textContent = msg;
        region.appendChild(node);
        setTimeout(function () {
          if (node.parentNode) node.parentNode.removeChild(node);
        }, 3200);
      }

      function setBanner(id, message) {
        var box = el(id);
        if (!box) return;
        if (!message) {
          box.textContent = "";
          box.classList.add("hidden");
        } else {
          box.textContent = message;
          box.classList.remove("hidden");
        }
      }

      function showScreen(name) {
        ["loading-view", "setup-view", "login-view", "unconfigured-view", "dashboard-view"].forEach(function (id) {
          el(id).classList.add("hidden");
        });
        el(name + "-view").classList.remove("hidden");
      }

      async function apiFetch(url, options) {
        var opts = Object.assign({ credentials: "same-origin" }, options || {});
        if (opts.body && !opts.headers) {
          opts.headers = { "Content-Type": "application/json" };
        }
        var res = await fetch(url, opts);
        var data = null;
        try {
          data = await res.json();
        } catch (_) {
          data = null;
        }
        if (res.status === 401 && !url.startsWith("/api/admin/login") && !url.startsWith("/api/admin/session")) {
          showScreen("login");
          setBanner("login-error", "Your session expired. Please sign in again.");
          throw new Error("Unauthorized");
        }
        if (!res.ok) {
          var errMsg = (data && (data.details && data.details.length ? data.error + ": " + data.details.join("; ") : data.error)) || ("Request failed (" + res.status + ")");
          throw new Error(errMsg);
        }
        return data;
      }

      async function bootstrap() {
        showScreen("loading");
        try {
          var session = await apiFetch("/api/admin/session");
          if (session.setupRequired) {
            showScreen("setup");
            return;
          }
          if (!session.configured) {
            if (session.bindingsPending) {
              el("unconfigured-title").textContent = "Cloudflare Bindings Pending";
              el("unconfigured-subtitle").textContent =
                "Build #1 provisioned your D1 database, R2 bucket, and encrypted secrets. Open Cloudflare Pages -> Deployments and click Retry deployment once to activate first-run admin setup.";
              el("unconfigured-retry-btn").classList.remove("hidden");
            } else {
              el("unconfigured-title").textContent = "Admin Auth Not Configured";
              el("unconfigured-subtitle").textContent =
                "Set ADMIN_PASSWORD and ENCRYPTION_KEY in your environment secrets to unlock the Control Panel.";
              el("unconfigured-retry-btn").classList.add("hidden");
            }
            showScreen("unconfigured");
            return;
          }
          if (!session.authenticated) {
            showScreen("login");
            return;
          }
          await loadDashboard();
          showScreen("dashboard");
        } catch (err) {
          showScreen("login");
          setBanner("login-error", err.message || "Failed to check admin session.");
        }
      }

      async function loadDashboard() {
        setBanner("dashboard-error", "");
        var params = new URLSearchParams();
        if (state.selectedGroup) params.set("group", state.selectedGroup);
        if (state.authFilter) params.set("authType", state.authFilter);
        if (state.searchQuery.trim()) params.set("q", state.searchQuery.trim());
        var queryStr = params.toString();

        var results = await Promise.all([
          apiFetch("/api/admin/overview"),
          apiFetch("/api/admin/servers" + (queryStr ? "?" + queryStr : ""))
        ]);
        state.overview = results[0];
        state.servers = results[1].servers || [];
        state.groups = results[1].groups || [];
        renderDashboard();
      }

      function renderDashboard() {
        var stats = (state.overview && state.overview.stats) || {};
        el("stat-servers").textContent = String(stats.totalServers || 0);
        el("stat-groups").textContent = String(stats.totalGroups || 0);
        el("stat-tools").textContent = String(stats.totalTools || 0);
        el("stat-oauth").textContent = String(stats.oauthPendingCount || 0);

        el("workspace-title").textContent = state.selectedGroup
          ? "Groups / " + state.selectedGroup
          : "All MCPs";

        renderGatewayBar();
        renderGroupNavigation();
        renderServersList();
        renderGroupDatalist();
      }

      function getCurrentGatewayUrl() {
        var gw = state.overview && state.overview.gateway;
        if (!gw) return "";
        return state.gatewayProtocol === "sse" ? (gw.sseUrl || "") : (gw.mcpUrl || "");
      }

      function maskUrl(rawUrl) {
        if (!rawUrl) return "Not configured";
        try {
          var u = new URL(rawUrl);
          var parts = u.pathname.split("/").filter(Boolean);
          if (parts.length >= 2) {
            return u.origin + "/••••••••/" + parts[parts.length - 1];
          }
          return rawUrl;
        } catch (_) {
          return rawUrl;
        }
      }

      function renderGatewayBar() {
        var rawUrl = getCurrentGatewayUrl();
        el("gateway-url-display").textContent = state.showSecretUrl ? (rawUrl || "Not configured") : maskUrl(rawUrl);
        el("toggle-secret-btn").textContent = state.showSecretUrl ? "Hide URL" : "Show URL";
        el("gw-tab-mcp").classList.toggle("active", state.gatewayProtocol === "mcp");
        el("gw-tab-sse").classList.toggle("active", state.gatewayProtocol === "sse");
      }

      function createGroupButton(label, count, groupValue, mobile) {
        var btn = document.createElement("button");
        btn.type = "button";
        btn.className = mobile ? "seg-btn" : "group-btn";
        if (state.selectedGroup === groupValue) btn.classList.add("active");

        if (mobile) {
          btn.textContent = label + " (" + count + ")";
        } else {
          var nameSpan = document.createElement("span");
          nameSpan.className = "group-name";
          nameSpan.textContent = label;
          var countSpan = document.createElement("span");
          countSpan.className = "tabular";
          countSpan.textContent = String(count);
          btn.appendChild(nameSpan);
          btn.appendChild(countSpan);
        }

        btn.addEventListener("click", function () {
          state.selectedGroup = groupValue;
          loadDashboard().catch(function (err) {
            setBanner("dashboard-error", err.message);
          });
        });
        return btn;
      }

      function renderGroupNavigation() {
        var total = (state.overview && state.overview.stats && state.overview.stats.totalServers) || 0;
        var side = el("sidebar-groups");
        var mob = el("mobile-groups");
        side.textContent = "";
        mob.textContent = "";

        side.appendChild(createGroupButton("All MCPs", total, "", false));
        mob.appendChild(createGroupButton("All", total, "", true));

        state.groups.forEach(function (grp) {
          side.appendChild(createGroupButton(grp.name, grp.count, grp.name, false));
          mob.appendChild(createGroupButton(grp.name, grp.count, grp.name, true));
        });
      }

      function renderGroupDatalist() {
        var dl = el("group-suggestions");
        dl.textContent = "";
        var seen = {};
        ["General", "DevTools", "Productivity"].concat(state.groups.map(function (g) { return g.name; })).forEach(function (name) {
          if (!name || seen[name]) return;
          seen[name] = true;
          var opt = document.createElement("option");
          opt.value = name;
          dl.appendChild(opt);
        });
      }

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

      function renderServersList() {
        var container = el("servers-list");
        container.textContent = "";

        if (!state.servers.length) {
          var empty = document.createElement("div");
          empty.className = "empty-state";
          var title = document.createElement("h3");
          title.className = "empty-title";
          title.textContent = state.searchQuery || state.authFilter || state.selectedGroup
            ? "No matching MCP servers"
            : "No MCP servers connected yet";
          var desc = document.createElement("p");
          desc.className = "empty-desc";
          desc.textContent = state.searchQuery || state.authFilter || state.selectedGroup
            ? "Try clearing your search or switching group and auth filters."
            : "Add your first remote MCP server with No Auth, Bearer Token, or OAuth 2.0.";
          empty.appendChild(title);
          empty.appendChild(desc);

          if (!state.searchQuery && !state.authFilter && !state.selectedGroup) {
            var addBtn = document.createElement("button");
            addBtn.type = "button";
            addBtn.className = "btn btn-primary";
            addBtn.textContent = "Add First MCP Server";
            addBtn.addEventListener("click", function () { openServerModal("create"); });
            empty.appendChild(addBtn);
          }
          container.appendChild(empty);
          return;
        }

        state.servers.forEach(function (srv) {
          var row = document.createElement("div");
          row.className = "server-row";

          var colPrimary = document.createElement("div");
          colPrimary.className = "srv-primary";
          var aliasEl = document.createElement("div");
          aliasEl.className = "srv-alias";
          aliasEl.textContent = srv.alias;
          var urlEl = document.createElement("div");
          urlEl.className = "srv-url";
          urlEl.textContent = srv.url;
          colPrimary.appendChild(aliasEl);
          colPrimary.appendChild(urlEl);
          if (srv.description) {
            var descEl = document.createElement("div");
            descEl.className = "srv-desc";
            descEl.textContent = srv.description;
            colPrimary.appendChild(descEl);
          }

          var colGroup = document.createElement("div");
          colGroup.className = "srv-meta";
          colGroup.textContent = srv.group_name;

          var colAuth = document.createElement("div");
          var authMeta = getAuthStatusText(srv);
          colAuth.className = "srv-meta " + authMeta.cls;
          colAuth.textContent = authMeta.text;

          var colTransport = document.createElement("div");
          colTransport.className = "srv-meta tabular";
          colTransport.textContent = srv.transport_type + " · " + srv.tools.length + (srv.tools.length === 1 ? " tool" : " tools");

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

          var toolsBtn = document.createElement("button");
          toolsBtn.type = "button";
          toolsBtn.className = "btn btn-ghost btn-sm";
          toolsBtn.textContent = "Tools";
          toolsBtn.addEventListener("click", function () { openInspectorDrawer("tools", srv.alias); });
          colActions.appendChild(toolsBtn);

          var editBtn = document.createElement("button");
          editBtn.type = "button";
          editBtn.className = "btn btn-ghost btn-sm";
          editBtn.textContent = "Edit";
          editBtn.addEventListener("click", function () { openServerModal("edit", srv); });
          colActions.appendChild(editBtn);

          var delBtn = document.createElement("button");
          delBtn.type = "button";
          delBtn.className = "btn btn-ghost btn-sm";
          delBtn.style.color = "var(--danger)";
          delBtn.textContent = "Delete";
          delBtn.addEventListener("click", function () { openDeleteModal(srv.alias); });
          colActions.appendChild(delBtn);

          row.appendChild(colPrimary);
          row.appendChild(colGroup);
          row.appendChild(colAuth);
          row.appendChild(colTransport);
          row.appendChild(colActions);
          container.appendChild(row);
        });
      }

      async function handleTestServer(alias, btn) {
        var origText = btn.textContent;
        btn.disabled = true;
        btn.textContent = "Testing…";
        try {
          var res = await apiFetch("/api/admin/servers/" + encodeURIComponent(alias) + "/test", { method: "POST" });
          showToast("Synced '" + alias + "' (" + res.toolCount + " tools via " + res.resolvedTransport + ").");
          await loadDashboard();
        } catch (err) {
          showToast(err.message, true);
        } finally {
          btn.disabled = false;
          btn.textContent = origText;
        }
      }

      async function handleStartOAuth(alias, btn) {
        if (btn) {
          btn.disabled = true;
        }
        el("oauth-fallback-banner").classList.add("hidden");
        try {
          var res = await apiFetch("/api/admin/servers/" + encodeURIComponent(alias) + "/oauth/start", { method: "POST" });
          if (res.mode === "client_credentials") {
            showToast(res.toolSyncWarning ? ("Token saved for '" + alias + "' (" + res.toolSyncWarning + ")") : ("Authorized '" + alias + "' via Client Credentials."));
            await loadDashboard();
            return;
          }
          if (res.authorizeUrl) {
            var popup = window.open(res.authorizeUrl, "mcp_nexus_oauth", "width=620,height=740");
            if (!popup) {
              el("oauth-fallback-link").setAttribute("href", res.authorizeUrl);
              el("oauth-fallback-banner").classList.remove("hidden");
              showToast("Use the banner link to complete OAuth authorization.");
            } else {
              showToast("Complete OAuth authorization in the opened window.");
            }
          }
        } catch (err) {
          showToast(err.message, true);
        } finally {
          if (btn) btn.disabled = false;
        }
      }

      function setModalAuthMode(mode) {
        state.modalAuthType = mode;
        ["none", "bearer", "oauth2"].forEach(function (m) {
          el("auth-tab-" + m).classList.toggle("active", m === mode);
        });
        el("bearer-section").classList.toggle("hidden", mode !== "bearer");
        el("oauth-section").classList.toggle("hidden", mode !== "oauth2");
        updateOAuthGrantVisibility();
      }

      function updateOAuthGrantVisibility() {
        var grant = el("oauth-grant").value;
        var isCode = state.modalAuthType === "oauth2" && grant === "authorization_code";
        el("oauth-auth-url-field").classList.toggle("hidden", !isCode);
        el("oauth-callback-field").classList.toggle("hidden", !isCode);

        if (isCode) {
          el("srv-test-label").textContent = "Launch OAuth authorization after saving";
        } else {
          el("srv-test-label").textContent = "Test connection & sync tools on save";
        }
      }

      function openServerModal(mode, srv) {
        state.modalMode = mode;
        state.editingAlias = srv ? srv.alias : null;
        setBanner("modal-error", "");

        var callbackUrl = (state.overview && state.overview.gateway && state.overview.gateway.oauthCallbackUrl) || (window.location.origin + "/api/oauth/callback");
        el("oauth-callback-display").value = callbackUrl;

        if (mode === "edit" && srv) {
          el("server-modal-title").textContent = "Edit MCP Server — " + srv.alias;
          el("srv-alias").value = srv.alias;
          el("srv-group").value = srv.group_name || "General";
          el("srv-url").value = srv.url;
          el("srv-transport").value = srv.transport_type || "auto";
          el("srv-desc").value = srv.description || "";
          el("srv-auth-header").value = "";
          el("bearer-edit-hint").classList.remove("hidden");
          el("oauth-grant").value = "authorization_code";
          el("oauth-auth-url").value = "";
          el("oauth-token-url").value = "";
          el("oauth-client-id").value = "";
          el("oauth-client-secret").value = "";
          el("oauth-scopes").value = "";
          el("srv-test-conn").checked = false;
          setModalAuthMode(srv.auth_type || "none");
        } else {
          el("server-modal-title").textContent = "Add MCP Server";
          el("srv-alias").value = "";
          el("srv-group").value = state.selectedGroup || "General";
          el("srv-url").value = "";
          el("srv-transport").value = "auto";
          el("srv-desc").value = "";
          el("srv-auth-header").value = "";
          el("bearer-edit-hint").classList.add("hidden");
          el("oauth-grant").value = "authorization_code";
          el("oauth-auth-url").value = "";
          el("oauth-token-url").value = "";
          el("oauth-client-id").value = "";
          el("oauth-client-secret").value = "";
          el("oauth-scopes").value = "";
          el("srv-test-conn").checked = true;
          setModalAuthMode("none");
        }

        el("server-modal-backdrop").classList.remove("hidden");
        el("srv-alias").focus();
      }

      function closeServerModal() {
        el("server-modal-backdrop").classList.add("hidden");
      }

      function openDeleteModal(alias) {
        state.deleteTargetAlias = alias;
        el("delete-confirm-text").textContent = "Remove '" + alias + "' and permanently delete its stored credentials and cached tool schemas?";
        el("delete-modal-backdrop").classList.remove("hidden");
      }

      function closeDeleteModal() {
        state.deleteTargetAlias = null;
        el("delete-modal-backdrop").classList.add("hidden");
      }

      function openInspectorDrawer(tab, alias) {
        state.drawerTab = tab;
        state.drawerAlias = alias || null;
        el("drawer-backdrop").classList.remove("hidden");
        switchDrawerTab(tab);
      }

      function closeInspectorDrawer() {
        el("drawer-backdrop").classList.add("hidden");
      }

      function switchDrawerTab(tab) {
        state.drawerTab = tab;
        el("drawer-tab-tools").classList.toggle("active", tab === "tools");
        el("drawer-tab-logs").classList.toggle("active", tab === "logs");
        el("drawer-tools-pane").classList.toggle("hidden", tab !== "tools");
        el("drawer-logs-pane").classList.toggle("hidden", tab !== "logs");

        if (tab === "tools") {
          renderToolsPane();
        } else {
          loadLogsPane();
        }
      }

      function renderToolsPane() {
        var pane = el("drawer-tools-pane");
        pane.textContent = "";
        var srv = state.servers.find(function (s) { return s.alias === state.drawerAlias; }) || state.servers[0];
        if (!srv) {
          el("drawer-title").textContent = "Tools Inspector";
          el("drawer-subtitle").textContent = "Select a connected server to inspect cached schemas.";
          var p = document.createElement("p");
          p.className = "field-hint";
          p.textContent = "No MCP servers available.";
          pane.appendChild(p);
          return;
        }

        state.drawerAlias = srv.alias;
        el("drawer-title").textContent = srv.alias + " — Tools (" + srv.tools.length + ")";
        el("drawer-subtitle").textContent = srv.group_name + " · " + srv.transport_type;

        if (!srv.tools.length) {
          var emptyP = document.createElement("p");
          emptyP.className = "field-hint";
          emptyP.textContent = "No cached tool schemas yet. Click Test on this server to sync remote tools.";
          pane.appendChild(emptyP);
          return;
        }

        srv.tools.forEach(function (tool) {
          var item = document.createElement("div");
          item.className = "tool-item";
          var nameDiv = document.createElement("div");
          nameDiv.style.fontWeight = "700";
          nameDiv.className = "mono";
          nameDiv.textContent = tool.name;
          item.appendChild(nameDiv);
          if (tool.description) {
            var descDiv = document.createElement("div");
            descDiv.style.fontSize = "13px";
            descDiv.style.color = "var(--text-secondary)";
            descDiv.style.marginTop = "4px";
            descDiv.textContent = tool.description;
            item.appendChild(descDiv);
          }
          var pre = document.createElement("pre");
          pre.className = "schema-pre";
          pre.textContent = JSON.stringify(tool.inputSchema || {}, null, 2);
          item.appendChild(pre);
          pane.appendChild(item);
        });
      }

      async function loadLogsPane() {
        el("drawer-title").textContent = state.drawerAlias
          ? "Execution Logs — " + state.drawerAlias
          : "All Execution Logs";
        el("drawer-subtitle").textContent = "Recent tool invocations and offloaded R2 payloads";

        var pane = el("drawer-logs-pane");
        pane.textContent = "Loading logs…";

        try {
          var url = "/api/admin/logs?limit=50" + (state.drawerAlias ? "&alias=" + encodeURIComponent(state.drawerAlias) : "");
          var res = await apiFetch(url);
          var logs = res.logs || [];
          pane.textContent = "";

          if (state.drawerAlias) {
            var allBtn = document.createElement("button");
            allBtn.type = "button";
            allBtn.className = "btn btn-sm";
            allBtn.style.marginBottom = "12px";
            allBtn.textContent = "Show All Servers";
            allBtn.addEventListener("click", function () {
              state.drawerAlias = null;
              loadLogsPane();
            });
            pane.appendChild(allBtn);
          }

          if (!logs.length) {
            var emptyP = document.createElement("p");
            emptyP.className = "field-hint";
            emptyP.textContent = "No tool executions recorded yet.";
            pane.appendChild(emptyP);
            return;
          }

          logs.forEach(function (entry) {
            var item = document.createElement("div");
            item.className = "log-item";

            var header = document.createElement("div");
            header.style.display = "flex";
            header.style.justifyContent = "space-between";
            header.style.alignItems = "center";
            header.style.gap = "8px";

            var leftWrap = document.createElement("div");
            leftWrap.style.display = "flex";
            leftWrap.style.alignItems = "center";
            leftWrap.style.gap = "6px";
            leftWrap.style.flexWrap = "wrap";
            leftWrap.style.minWidth = "0";

            var left = document.createElement("strong");
            left.className = "mono";
            left.textContent = entry.alias + " / " + entry.tool_name;
            leftWrap.appendChild(left);

            if (entry.agent_name) {
              var agentTag = document.createElement("span");
              agentTag.className = "mono";
              agentTag.style.fontSize = "11.5px";
              agentTag.style.padding = "1px 6px";
              agentTag.style.borderRadius = "4px";
              agentTag.style.background = "var(--surface-subtle)";
              agentTag.style.border = "1px solid var(--border)";
              agentTag.style.color = "var(--text-secondary)";
              agentTag.textContent = "[agent: " + entry.agent_name + "]";
              leftWrap.appendChild(agentTag);
            }

            var status = document.createElement("span");
            status.className = entry.status === "error" ? "status-danger" : "status-ok";
            status.style.flexShrink = "0";
            status.textContent = entry.status + (entry.duration_ms != null ? " · " + entry.duration_ms + " ms" : "");

            header.appendChild(leftWrap);
            header.appendChild(status);
            item.appendChild(header);

            var ts = document.createElement("div");
            ts.className = "field-hint tabular";
            ts.textContent = entry.created_at;
            item.appendChild(ts);

            if (entry.error_message) {
              var errDiv = document.createElement("pre");
              errDiv.className = "schema-pre";
              errDiv.style.color = "var(--danger)";
              errDiv.textContent = entry.error_message;
              item.appendChild(errDiv);
            }

            if (entry.r2_output_key) {
              var r2Wrap = document.createElement("div");
              r2Wrap.style.marginTop = "8px";
              var r2Btn = document.createElement("button");
              r2Btn.type = "button";
              r2Btn.className = "btn btn-sm";
              r2Btn.textContent = "Inspect R2 Output";
              r2Btn.addEventListener("click", function () {
                loadR2Chunk(entry.r2_output_key, 0, item);
              });
              r2Wrap.appendChild(r2Btn);
              item.appendChild(r2Wrap);
            }

            pane.appendChild(item);
          });
        } catch (err) {
          pane.textContent = err.message;
        }
      }

      async function loadR2Chunk(key, offset, parentItem) {
        try {
          var res = await apiFetch("/api/admin/r2?key=" + encodeURIComponent(key) + "&offset=" + offset + "&limit=4000");
          var chunk = res.chunk;
          var existingBox = parentItem.querySelector(".r2-viewer");
          if (existingBox) existingBox.parentNode.removeChild(existingBox);

          var box = document.createElement("div");
          box.className = "r2-viewer";
          var meta = document.createElement("div");
          meta.className = "field-hint tabular";
          meta.style.marginTop = "8px";
          meta.textContent = chunk.key + " (" + chunk.offset + "–" + (chunk.offset + chunk.returnedLength) + " / " + chunk.totalLength + " chars)";
          var pre = document.createElement("pre");
          pre.className = "schema-pre";
          pre.textContent = chunk.content;
          box.appendChild(meta);
          box.appendChild(pre);

          if (chunk.hasMore && chunk.nextOffset !== null) {
            var nextBtn = document.createElement("button");
            nextBtn.type = "button";
            nextBtn.className = "btn btn-sm";
            nextBtn.style.marginTop = "6px";
            nextBtn.textContent = "Load Next Chunk";
            nextBtn.addEventListener("click", function () {
              loadR2Chunk(key, chunk.nextOffset, parentItem);
            });
            box.appendChild(nextBtn);
          }

          parentItem.appendChild(box);
        } catch (err) {
          showToast(err.message, true);
        }
      }

      // Event Wiring
      el("setup-form").addEventListener("submit", async function (e) {
        e.preventDefault();
        setBanner("setup-error", "");
        var username = el("setup-username").value.trim() || "admin";
        var password = el("setup-password").value;
        var confirm = el("setup-confirm").value;
        if (password !== confirm) {
          setBanner("setup-error", "Passwords do not match.");
          return;
        }
        el("setup-submit").disabled = true;
        try {
          await apiFetch("/api/admin/setup", {
            method: "POST",
            body: JSON.stringify({ username: username, password: password })
          });
          await loadDashboard();
          showScreen("dashboard");
        } catch (err) {
          setBanner("setup-error", err.message);
        } finally {
          el("setup-submit").disabled = false;
        }
      });

      el("login-form").addEventListener("submit", async function (e) {
        e.preventDefault();
        setBanner("login-error", "");
        el("login-submit").disabled = true;
        try {
          await apiFetch("/api/admin/login", {
            method: "POST",
            body: JSON.stringify({
              username: el("login-username").value.trim() || "admin",
              password: el("login-password").value
            })
          });
          el("login-password").value = "";
          await loadDashboard();
          showScreen("dashboard");
        } catch (err) {
          setBanner("login-error", err.message);
        } finally {
          el("login-submit").disabled = false;
        }
      });

      function handleLogout() {
        apiFetch("/api/admin/logout", { method: "POST" }).catch(function () {}).finally(function () {
          showScreen("login");
        });
      }

      el("logout-btn").addEventListener("click", handleLogout);
      el("mobile-logout-btn").addEventListener("click", handleLogout);
      el("unconfigured-retry-btn").addEventListener("click", function () {
        void bootstrap();
      });

      el("gw-tab-mcp").addEventListener("click", function () {
        state.gatewayProtocol = "mcp";
        renderGatewayBar();
      });
      el("gw-tab-sse").addEventListener("click", function () {
        state.gatewayProtocol = "sse";
        renderGatewayBar();
      });
      el("toggle-secret-btn").addEventListener("click", function () {
        state.showSecretUrl = !state.showSecretUrl;
        renderGatewayBar();
      });
      el("copy-gateway-btn").addEventListener("click", async function () {
        var url = getCurrentGatewayUrl();
        if (!url) return;
        try {
          await navigator.clipboard.writeText(url);
          showToast("Copied Master MCP URL.");
        } catch (_) {
          state.showSecretUrl = true;
          renderGatewayBar();
          showToast("Copy from the visible URL box.");
        }
      });
      el("copy-callback-btn").addEventListener("click", async function () {
        var val = el("oauth-callback-display").value;
        if (!val) return;
        try {
          await navigator.clipboard.writeText(val);
          showToast("Copied OAuth callback URL.");
        } catch (_) {}
      });

      var searchTimer = null;
      el("search-input").addEventListener("input", function (e) {
        state.searchQuery = e.target.value || "";
        clearTimeout(searchTimer);
        searchTimer = setTimeout(function () {
          loadDashboard().catch(function (err) {
            setBanner("dashboard-error", err.message);
          });
        }, 180);
      });

      document.querySelectorAll(".auth-filter").forEach(function (btn) {
        btn.addEventListener("click", function () {
          state.authFilter = btn.getAttribute("data-auth") || "";
          document.querySelectorAll(".auth-filter").forEach(function (b) {
            b.classList.toggle("active", b === btn);
          });
          loadDashboard().catch(function (err) {
            setBanner("dashboard-error", err.message);
          });
        });
      });

      el("add-mcp-btn").addEventListener("click", function () { openServerModal("create"); });
      el("close-server-modal").addEventListener("click", closeServerModal);
      el("cancel-server-modal").addEventListener("click", closeServerModal);

      ["none", "bearer", "oauth2"].forEach(function (m) {
        el("auth-tab-" + m).addEventListener("click", function () { setModalAuthMode(m); });
      });
      el("oauth-grant").addEventListener("change", updateOAuthGrantVisibility);

      el("server-form").addEventListener("submit", async function (e) {
        e.preventDefault();
        setBanner("modal-error", "");
        var saveBtn = el("save-server-btn");
        saveBtn.disabled = true;

        var aliasVal = el("srv-alias").value.trim();
        var groupVal = el("srv-group").value.trim() || "General";
        var urlVal = el("srv-url").value.trim();
        var transportVal = el("srv-transport").value;
        var descVal = el("srv-desc").value.trim();
        var testConn = el("srv-test-conn").checked;

        try {
          var payload = {
            group: groupVal,
            url: urlVal,
            transport: transportVal,
            description: descVal,
            authType: state.modalAuthType
          };

          if (state.modalAuthType === "bearer") {
            var headerVal = el("srv-auth-header").value.trim();
            if (headerVal) {
              payload.authHeader = headerVal;
            } else if (state.modalMode === "create") {
              throw new Error("Authorization header is required for Bearer auth.");
            }
          } else if (state.modalAuthType === "oauth2") {
            var grantVal = el("oauth-grant").value;
            var tokenUrlVal = el("oauth-token-url").value.trim();
            var clientIdVal = el("oauth-client-id").value.trim();
            var authUrlVal = el("oauth-auth-url").value.trim();
            var secretVal = el("oauth-client-secret").value.trim();
            var scopesVal = el("oauth-scopes").value.trim();

            if (tokenUrlVal || clientIdVal || state.modalMode === "create") {
              payload.oauthConfig = {
                grantType: grantVal,
                authorizationUrl: grantVal === "authorization_code" ? authUrlVal : undefined,
                tokenUrl: tokenUrlVal,
                clientId: clientIdVal,
                clientSecret: secretVal || undefined,
                scopes: scopesVal || undefined
              };
            }
          }

          if (state.modalMode === "create") {
            payload.alias = aliasVal;
            payload.testConnection = testConn;
            var createRes = await apiFetch("/api/admin/servers", {
              method: "POST",
              body: JSON.stringify(payload)
            });
            closeServerModal();
            await loadDashboard();
            if (createRes.needsOAuthConsent && testConn) {
              await handleStartOAuth(aliasVal);
            } else {
              showToast("Added MCP server '" + aliasVal + "'.");
            }
          } else {
            if (aliasVal !== state.editingAlias) {
              payload.newAlias = aliasVal;
            }
            payload.refreshTools = testConn && state.modalAuthType !== "oauth2";
            await apiFetch("/api/admin/servers/" + encodeURIComponent(state.editingAlias), {
              method: "PATCH",
              body: JSON.stringify(payload)
            });
            closeServerModal();
            await loadDashboard();
            if (state.modalAuthType === "oauth2" && testConn) {
              await handleStartOAuth(aliasVal);
            } else {
              showToast("Updated MCP server '" + aliasVal + "'.");
            }
          }
        } catch (err) {
          setBanner("modal-error", err.message);
        } finally {
          saveBtn.disabled = false;
        }
      });

      el("cancel-delete-btn").addEventListener("click", closeDeleteModal);
      el("confirm-delete-btn").addEventListener("click", async function () {
        if (!state.deleteTargetAlias) return;
        var target = state.deleteTargetAlias;
        el("confirm-delete-btn").disabled = true;
        try {
          await apiFetch("/api/admin/servers/" + encodeURIComponent(target), { method: "DELETE" });
          closeDeleteModal();
          await loadDashboard();
          showToast("Deleted '" + target + "'.");
        } catch (err) {
          closeDeleteModal();
          showToast(err.message, true);
        } finally {
          el("confirm-delete-btn").disabled = false;
        }
      });

      el("open-logs-btn").addEventListener("click", function () { openInspectorDrawer("logs", null); });
      el("mobile-logs-btn").addEventListener("click", function () { openInspectorDrawer("logs", null); });
      el("close-drawer-btn").addEventListener("click", closeInspectorDrawer);
      el("drawer-tab-tools").addEventListener("click", function () { switchDrawerTab("tools"); });
      el("drawer-tab-logs").addEventListener("click", function () { switchDrawerTab("logs"); });

      el("server-modal-backdrop").addEventListener("click", function (ev) {
        if (ev.target === el("server-modal-backdrop")) closeServerModal();
      });
      el("delete-modal-backdrop").addEventListener("click", function (ev) {
        if (ev.target === el("delete-modal-backdrop")) closeDeleteModal();
      });
      el("drawer-backdrop").addEventListener("click", function (ev) {
        if (ev.target === el("drawer-backdrop")) closeInspectorDrawer();
      });
      document.addEventListener("keydown", function (ev) {
        if (ev.key === "Escape") {
          closeServerModal();
          closeDeleteModal();
          closeInspectorDrawer();
        }
      });

      window.addEventListener("message", function (ev) {
        if (ev.origin !== window.location.origin) return;
        if (ev.data && ev.data.type === "mcp-nexus-oauth-complete") {
          el("oauth-fallback-banner").classList.add("hidden");
          loadDashboard().catch(function () {});
          showToast(ev.data.ok
            ? ("OAuth connected for '" + (ev.data.alias || "server") + "'.")
            : ("OAuth failed for '" + (ev.data.alias || "server") + "'."), !ev.data.ok);
        }
      });

      bootstrap();
    })();
  </script>
</body>
</html>`;
}
