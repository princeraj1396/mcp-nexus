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
      --surface-elevated: #ffffff;
      --border: #e2e8f0;
      --border-strong: #cbd5e1;
      --text: #0f172a;
      --text-secondary: #475569;
      --text-muted: #64748b;
      --accent: #0284c7;
      --accent-hover: #0369a1;
      --accent-tint: #f0f9ff;
      --accent-text: #ffffff;
      --success: #15803d;
      --success-tint: #f0fdf4;
      --warn: #b45309;
      --warn-tint: #fffbeb;
      --danger: #b91c1c;
      --danger-hover: #991b1b;
      --danger-tint: #fef2f2;
      --radius: 8px;
      --radius-sm: 6px;
      --radius-xs: 4px;
      --shadow-sm: 0 1px 2px 0 rgba(0, 0, 0, 0.05);
      --shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.07), 0 2px 4px -2px rgba(0, 0, 0, 0.05);
      --shadow-lg: 0 10px 15px -3px rgba(0, 0, 0, 0.08), 0 4px 6px -4px rgba(0, 0, 0, 0.04);
      --backdrop: rgba(15, 23, 42, 0.5);
      --font-sans: 'Plus Jakarta Sans', 'Manrope', ui-sans-serif, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
      --font-mono: 'JetBrains Mono', ui-monospace, 'SFMono-Regular', Menlo, Consolas, monospace;
      --color-scheme: light;
    }

    [data-theme="dark"] {
      --bg: #090d16;
      --surface: #0f172a;
      --surface-subtle: #17223b;
      --surface-elevated: #1e293b;
      --border: #26334d;
      --border-strong: #3b4e76;
      --text: #f8fafc;
      --text-secondary: #94a3b8;
      --text-muted: #64748b;
      --accent: #38bdf8;
      --accent-hover: #7dd3fc;
      --accent-tint: rgba(56, 189, 248, 0.12);
      --accent-text: #090d16;
      --success: #34d399;
      --success-tint: rgba(52, 211, 153, 0.12);
      --warn: #fbbf24;
      --warn-tint: rgba(251, 191, 36, 0.12);
      --danger: #f87171;
      --danger-hover: #ef4444;
      --danger-tint: rgba(248, 113, 113, 0.12);
      --shadow-sm: 0 1px 2px 0 rgba(0, 0, 0, 0.4);
      --shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.5), 0 2px 4px -2px rgba(0, 0, 0, 0.4);
      --shadow-lg: 0 10px 15px -3px rgba(0, 0, 0, 0.6), 0 4px 6px -4px rgba(0, 0, 0, 0.5);
      --backdrop: rgba(0, 0, 0, 0.7);
      --color-scheme: dark;
    }

    @media (prefers-color-scheme: dark) {
      :root:not([data-theme="light"]) {
        --bg: #090d16;
        --surface: #0f172a;
        --surface-subtle: #17223b;
        --surface-elevated: #1e293b;
        --border: #26334d;
        --border-strong: #3b4e76;
        --text: #f8fafc;
        --text-secondary: #94a3b8;
        --text-muted: #64748b;
        --accent: #38bdf8;
        --accent-hover: #7dd3fc;
        --accent-tint: rgba(56, 189, 248, 0.12);
        --accent-text: #090d16;
        --success: #34d399;
        --success-tint: rgba(52, 211, 153, 0.12);
        --warn: #fbbf24;
        --warn-tint: rgba(251, 191, 36, 0.12);
        --danger: #f87171;
        --danger-hover: #ef4444;
        --danger-tint: rgba(248, 113, 113, 0.12);
        --shadow-sm: 0 1px 2px 0 rgba(0, 0, 0, 0.4);
        --shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.5), 0 2px 4px -2px rgba(0, 0, 0, 0.4);
        --shadow-lg: 0 10px 15px -3px rgba(0, 0, 0, 0.6), 0 4px 6px -4px rgba(0, 0, 0, 0.5);
        --backdrop: rgba(0, 0, 0, 0.7);
        --color-scheme: dark;
      }
    }

    *, *::before, *::after {
      box-sizing: border-box;
    }

    html {
      color-scheme: var(--color-scheme);
    }

    html, body {
      margin: 0;
      padding: 0;
      background: var(--bg);
      color: var(--text);
      font-family: var(--font-sans);
      font-size: 13px;
      line-height: 1.45;
      -webkit-font-smoothing: antialiased;
    }

    body, .app-shell, .sidebar, .topbar, .workspace, .auth-card, .modal, .drawer, .gateway-bar, .server-card, .btn, .input, .select, .segmented {
      transition: background-color 150ms ease, border-color 150ms ease, color 150ms ease;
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
    a:focus-visible,
    .btn:focus-visible,
    .seg-btn:focus-visible,
    .group-btn:focus-visible,
    .group-edit-btn:focus-visible,
    .short-id-badge:focus-visible,
    .nav-item-btn:focus-visible,
    .theme-toggle:focus-visible {
      outline: 2px solid var(--accent);
      outline-offset: 2px;
      box-shadow: 0 0 0 3px var(--accent-tint);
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
      gap: 5px;
      min-height: 32px;
      padding: 0 11px;
      border-radius: var(--radius-sm);
      border: 1px solid var(--border);
      background: var(--surface);
      color: var(--text);
      font-size: 12.5px;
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
      color: var(--accent-text);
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
      padding: 0 8px;
      min-height: 28px;
      font-size: 12px;
    }

    .btn-ghost:hover:not(:disabled) {
      background: var(--surface-subtle);
      color: var(--text);
    }

    .btn-sm {
      min-height: 26px;
      padding: 0 8px;
      font-size: 11.5px;
    }

    /* Form Controls */
    .field {
      display: flex;
      flex-direction: column;
      gap: 4px;
      margin-bottom: 10px;
    }

    .field-label {
      font-size: 12px;
      font-weight: 600;
      color: var(--text);
    }

    .field-hint {
      font-size: 11.5px;
      color: var(--text-muted);
    }

    .input, .select, .textarea {
      width: 100%;
      min-height: 32px;
      padding: 5px 9px;
      border-radius: var(--radius-sm);
      border: 1px solid var(--border-strong);
      background: var(--surface);
      color: var(--text);
      font-size: 12.5px;
    }

    .textarea {
      min-height: 58px;
      resize: vertical;
    }

    .grid-2 {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 10px;
    }

    /* Banners */
    .alert {
      padding: 8px 12px;
      border-radius: var(--radius-sm);
      border: 1px solid var(--border);
      background: var(--surface);
      font-size: 12px;
      line-height: 1.4;
      margin-bottom: 10px;
    }

    .alert-error {
      border-color: var(--danger);
      background: var(--danger-tint);
      color: var(--danger);
    }

    .alert-info {
      border-color: var(--accent);
      background: var(--accent-tint);
      color: var(--text);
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
      max-width: 360px;
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: var(--radius);
      box-shadow: var(--shadow-lg);
      padding: 24px 22px;
    }

    .auth-brand-wrap {
      display: flex;
      align-items: center;
      gap: 8px;
      margin-bottom: 6px;
    }

    .auth-brand {
      font-size: 19px;
      font-weight: 700;
      letter-spacing: -0.02em;
      margin: 0;
    }

    .auth-subtitle {
      margin: 0 0 16px;
      font-size: 12.5px;
      color: var(--text-secondary);
    }

    .auth-topbar {
      position: fixed;
      top: 14px;
      right: 14px;
      z-index: 20;
    }

    body:has(#dashboard-view:not(.hidden)) .auth-topbar {
      display: none !important;
    }

    .brand-icon {
      color: var(--accent);
      display: inline-block;
      vertical-align: middle;
      flex-shrink: 0;
    }

    @keyframes spin-pulse {
      0% { transform: scale(0.96); opacity: 0.8; }
      50% { transform: scale(1.04); opacity: 1; }
      100% { transform: scale(0.96); opacity: 0.8; }
    }
    .spin-pulse {
      animation: spin-pulse 2s ease-in-out infinite;
    }

    .theme-toggle {
      gap: 6px;
    }

    .theme-icon-wrap {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      line-height: 0;
    }

    /* Dashboard Shell */
    .app-shell {
      min-height: 100vh;
      display: grid;
      grid-template-columns: 210px minmax(0, 1fr);
    }

    .sidebar {
      background: var(--surface);
      border-right: 1px solid var(--border);
      padding: 12px 10px;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      gap: 12px;
    }

    .sidebar-brand {
      padding: 2px 6px 10px;
      border-bottom: 1px solid var(--border);
      font-size: 14.5px;
      font-weight: 700;
      letter-spacing: -0.02em;
      white-space: nowrap;
      display: flex;
      align-items: center;
      gap: 8px;
    }

    .nav-section-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 6px;
      padding: 8px 4px 4px 6px;
    }

    .nav-section-title {
      padding: 0;
      font-size: 11px;
      font-weight: 600;
      color: var(--text-muted);
    }

    .nav-add-btn {
      min-height: 22px;
      padding: 0 6px;
      font-size: 11px;
      font-weight: 600;
      border-radius: var(--radius-xs);
      border: 1px solid var(--border);
      background: var(--surface);
      color: var(--text-secondary);
      line-height: 1;
      transition: background-color 140ms, border-color 140ms, color 140ms;
    }

    .nav-add-btn:hover {
      background: var(--accent-tint);
      border-color: var(--accent);
      color: var(--accent);
    }

    .nav-divider {
      height: 1px;
      background: var(--border);
      margin: 10px 4px 6px;
    }

    .nav-item-btn {
      width: 100%;
      min-height: 30px;
      padding: 0 8px;
      border-radius: var(--radius-sm);
      border: 1px solid transparent;
      background: transparent;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 6px;
      font-size: 12px;
      font-weight: 600;
      color: var(--text-secondary);
      text-align: left;
      transition: background-color 140ms, color 140ms, border-color 140ms;
    }

    .nav-item-btn:hover {
      background: var(--surface-subtle);
      color: var(--text);
    }

    .nav-item-btn.active {
      background: var(--accent-tint);
      color: var(--accent);
      border-color: var(--border);
    }

    .nav-item-left {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      min-width: 0;
    }

    .nav-status-pill {
      font-size: 10px;
      font-weight: 600;
      padding: 1px 5px;
      border-radius: 999px;
      line-height: 1.2;
      flex-shrink: 0;
      border: 1px solid var(--border);
      background: var(--surface-subtle);
      color: var(--text-muted);
    }

    .nav-status-pill.is-active {
      background: var(--success-tint);
      color: var(--success);
      border-color: rgba(21, 128, 61, 0.25);
    }

    .group-nav {
      display: flex;
      flex-direction: column;
      gap: 2px;
    }

    .group-item-row {
      display: flex;
      align-items: center;
      gap: 2px;
      min-width: 0;
    }

    .group-btn {
      flex: 1;
      min-width: 0;
      width: 100%;
      min-height: 28px;
      padding: 0 7px;
      border-radius: var(--radius-sm);
      border: 1px solid transparent;
      background: transparent;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 6px;
      font-size: 12px;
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

    .group-name-wrap {
      display: inline-flex;
      align-items: center;
      gap: 5px;
      min-width: 0;
      overflow: hidden;
    }

    .group-name {
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .group-meta-dot {
      width: 5px;
      height: 5px;
      border-radius: 50%;
      background: var(--success);
      flex-shrink: 0;
    }

    .group-edit-btn {
      width: 24px;
      height: 26px;
      padding: 0;
      border: 1px solid transparent;
      border-radius: var(--radius-xs);
      background: transparent;
      color: var(--text-muted);
      display: inline-flex;
      align-items: center;
      justify-content: center;
      flex-shrink: 0;
      opacity: 0.45;
      transition: opacity 140ms, background-color 140ms, color 140ms, border-color 140ms;
    }

    .group-item-row:hover .group-edit-btn,
    .group-item-row:focus-within .group-edit-btn,
    .group-edit-btn:hover {
      opacity: 1;
    }

    .group-edit-btn:hover {
      background: var(--surface-subtle);
      border-color: var(--border);
      color: var(--text);
    }

    .sidebar-footer {
      border-top: 1px solid var(--border);
      padding-top: 10px;
      display: flex;
      flex-direction: column;
      gap: 6px;
    }

    .main-column {
      display: flex;
      flex-direction: column;
      min-width: 0;
    }

    .topbar {
      min-height: 46px;
      background: var(--surface);
      border-bottom: 1px solid var(--border);
      padding: 6px 16px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
    }

    .topbar-left {
      display: flex;
      align-items: center;
      gap: 8px;
      min-width: 0;
    }

    .breadcrumb {
      margin: 0;
      font-size: 13.5px;
      font-weight: 700;
      letter-spacing: -0.01em;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }

    .topbar-actions {
      display: flex;
      align-items: center;
      gap: 6px;
      flex-shrink: 0;
    }

    .workspace {
      padding: 12px 16px 24px;
      max-width: 1240px;
      width: 100%;
    }

    /* Master Gateway Hub */
    .gateway-bar.gateway-hub {
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: var(--radius);
      box-shadow: var(--shadow-sm);
      padding: 10px 14px;
      margin-bottom: 12px;
      display: flex;
      flex-direction: column;
      gap: 8px;
    }

    .gateway-hub-header {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
    }

    .gateway-title-wrap {
      display: flex;
      align-items: center;
      gap: 8px;
    }

    .gateway-label {
      font-size: 12.5px;
      font-weight: 700;
      color: var(--text);
      letter-spacing: -0.01em;
    }

    .gw-status-badge {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      font-size: 10.5px;
      font-weight: 600;
      padding: 1px 6px;
      border-radius: 999px;
      background: var(--success-tint);
      color: var(--success);
      border: 1px solid rgba(21, 128, 61, 0.2);
    }

    .status-dot {
      width: 5px;
      height: 5px;
      border-radius: 50%;
      background: var(--success);
      box-shadow: 0 0 0 2px rgba(21, 128, 61, 0.25);
    }

    .segmented {
      display: inline-flex;
      align-items: center;
      padding: 2px;
      border-radius: var(--radius-sm);
      background: var(--surface-subtle);
      border: 1px solid var(--border);
      gap: 2px;
    }

    .seg-btn {
      min-height: 24px;
      padding: 0 8px;
      border: none;
      border-radius: 4px;
      background: transparent;
      color: var(--text-secondary);
      font-size: 11.5px;
      font-weight: 600;
      white-space: nowrap;
    }

    .seg-btn.active {
      background: var(--surface);
      color: var(--text);
      box-shadow: 0 1px 2px rgba(15, 23, 42, 0.06);
    }

    .gateway-url-row {
      display: flex;
      align-items: center;
      gap: 6px;
      width: 100%;
    }

    .gateway-url-box {
      font-family: var(--font-mono);
      font-size: 12px;
      color: var(--text);
      background: var(--surface-subtle);
      border: 1px solid var(--border-strong);
      border-radius: var(--radius-sm);
      padding: 5px 10px;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      flex: 1;
      min-width: 0;
      user-select: all;
    }

    .gateway-actions {
      display: flex;
      align-items: center;
      gap: 6px;
      flex-shrink: 0;
    }

    .gateway-hub-footer {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 6px;
      padding-top: 5px;
      border-top: 1px solid var(--border);
      font-size: 11px;
      color: var(--text-muted);
    }

    .compat-label {
      font-weight: 600;
      color: var(--text-secondary);
    }

    .compat-pills {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 5px;
    }

    .compat-pill {
      font-size: 10px;
      font-weight: 500;
      padding: 1px 6px;
      border-radius: 3px;
      background: var(--surface-subtle);
      border: 1px solid var(--border);
      color: var(--text-secondary);
    }

    .btn-copied {
      background: var(--success-tint) !important;
      border-color: var(--success) !important;
      color: var(--success) !important;
    }

    /* KPI Metric Cards Grid */
    .kpi-grid {
      display: grid;
      grid-template-columns: repeat(4, 1fr);
      gap: 10px;
      margin-bottom: 12px;
    }

    .kpi-card {
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: var(--radius);
      box-shadow: var(--shadow-sm);
      padding: 8px 12px;
      display: flex;
      flex-direction: column;
      gap: 4px;
      transition: border-color 140ms ease, box-shadow 140ms ease;
    }

    .kpi-card:hover {
      border-color: var(--border-strong);
      box-shadow: var(--shadow);
    }

    .kpi-label {
      font-size: 10.5px;
      font-weight: 600;
      color: var(--text-secondary);
      text-transform: uppercase;
      letter-spacing: 0.04em;
    }

    .kpi-value-wrap {
      display: flex;
      align-items: baseline;
      justify-content: space-between;
      gap: 6px;
    }

    .kpi-value {
      font-family: var(--font-mono);
      font-size: 19px;
      font-weight: 700;
      line-height: 1;
      color: var(--text);
      letter-spacing: -0.02em;
    }

    .kpi-badge {
      font-size: 10px;
      font-weight: 600;
      padding: 1px 5px;
      border-radius: 3px;
      white-space: nowrap;
    }

    .kpi-badge-neutral {
      background: var(--surface-subtle);
      color: var(--text-muted);
      border: 1px solid var(--border);
    }

    .kpi-badge-info {
      background: var(--accent-tint);
      color: var(--accent);
      border: 1px solid var(--accent);
    }

    .kpi-badge-success {
      background: var(--success-tint);
      color: var(--success);
      border: 1px solid rgba(21, 128, 61, 0.25);
    }

    .kpi-badge-warn {
      background: var(--warn-tint);
      color: var(--warn);
      border: 1px solid rgba(180, 83, 9, 0.25);
    }

    /* Mobile Group Selector */
    .mobile-groups {
      display: none;
      gap: 6px;
      overflow-x: auto;
      padding-bottom: 10px;
      margin-bottom: 6px;
    }

    /* Filter Toolbar */
    .toolbar {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      margin-bottom: 10px;
    }

    .search-wrap {
      flex: 1;
      min-width: 180px;
      max-width: 320px;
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
      grid-template-columns: minmax(180px, 1.2fr) 95px 135px 130px 220px;
      align-items: center;
      gap: 10px;
      padding: 8px 14px;
      border-bottom: 1px solid var(--border);
      transition: background-color 120ms;
    }

    .server-row:last-child {
      border-bottom: none;
    }

    .server-row:hover {
      background: var(--surface-subtle);
    }

    .server-head {
      background: var(--surface-subtle);
      font-size: 11px;
      font-weight: 700;
      color: var(--text-muted);
      text-transform: uppercase;
      letter-spacing: 0.04em;
      padding: 7px 14px;
    }

    .server-head:hover {
      background: var(--surface-subtle);
    }

    .srv-primary {
      min-width: 0;
    }

    .srv-alias-row {
      display: flex;
      align-items: center;
      gap: 5px;
      min-width: 0;
      flex-wrap: nowrap;
    }

    .srv-alias {
      font-size: 13px;
      font-weight: 700;
      color: var(--text);
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
      min-width: 0;
    }

    .short-id-badge {
      font-family: var(--font-mono);
      font-size: 10px;
      font-weight: 700;
      letter-spacing: 0.04em;
      padding: 1px 5px;
      min-height: 18px;
      border-radius: var(--radius-xs);
      background: var(--accent-tint);
      color: var(--accent);
      border: 1px solid var(--border);
      white-space: nowrap;
      flex-shrink: 0;
      line-height: 1.2;
      transition: background-color 120ms, border-color 120ms, color 120ms;
    }

    .short-id-badge:hover {
      border-color: var(--accent);
    }

    .short-id-badge.is-copied {
      background: var(--success-tint);
      color: var(--success);
      border-color: var(--success);
    }

    .ai-badge {
      font-size: 9.5px;
      font-weight: 700;
      letter-spacing: 0.03em;
      padding: 1px 4px;
      border-radius: 3px;
      background: var(--success-tint);
      color: var(--success);
      border: 1px solid rgba(21, 128, 61, 0.22);
      white-space: nowrap;
      flex-shrink: 0;
      line-height: 1.2;
    }

    .srv-url {
      font-family: var(--font-mono);
      font-size: 11.5px;
      color: var(--text-muted);
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
      margin-top: 1px;
    }

    .srv-desc {
      font-size: 11.5px;
      color: var(--text-secondary);
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
      margin-top: 1px;
    }

    /* Group Context Banner */
    .group-context-banner {
      background: var(--surface);
      border: 1px solid var(--border);
      border-left: 3px solid var(--accent);
      border-radius: var(--radius-sm);
      padding: 9px 12px;
      margin-bottom: 10px;
      display: flex;
      align-items: flex-start;
      justify-content: space-between;
      gap: 10px;
    }

    .group-context-banner.is-empty {
      padding: 6px 12px;
      border-left-color: var(--border-strong);
      align-items: center;
    }

    .group-context-main {
      min-width: 0;
      flex: 1;
      display: flex;
      flex-direction: column;
      gap: 3px;
    }

    .group-context-head {
      display: flex;
      align-items: center;
      gap: 6px;
      flex-wrap: wrap;
    }

    .group-context-title {
      font-size: 12px;
      font-weight: 700;
      color: var(--text);
    }

    .group-context-desc {
      font-size: 11.5px;
      color: var(--text-secondary);
      line-height: 1.4;
      word-break: break-word;
    }

    .group-context-ai {
      margin-top: 3px;
      padding: 5px 8px;
      border-radius: var(--radius-xs);
      background: var(--surface-subtle);
      border: 1px solid var(--border);
      font-family: var(--font-mono);
      font-size: 11px;
      color: var(--text-secondary);
      white-space: pre-wrap;
      word-break: break-word;
      max-height: 92px;
      overflow-y: auto;
    }

    /* Master AI Instructions View */
    .instructions-panel {
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: var(--radius);
      box-shadow: var(--shadow-sm);
      padding: 14px 16px;
      display: flex;
      flex-direction: column;
      gap: 10px;
    }

    .instructions-head {
      display: flex;
      flex-wrap: wrap;
      align-items: flex-start;
      justify-content: space-between;
      gap: 8px;
      padding-bottom: 10px;
      border-bottom: 1px solid var(--border);
    }

    .instructions-title-row {
      display: flex;
      align-items: center;
      gap: 8px;
      flex-wrap: wrap;
    }

    .instructions-title {
      margin: 0;
      font-size: 15px;
      font-weight: 700;
      color: var(--text);
      letter-spacing: -0.01em;
    }

    .instructions-sub {
      margin: 3px 0 0;
      font-size: 12px;
      color: var(--text-secondary);
      max-width: 720px;
      line-height: 1.45;
    }

    .instructions-textarea {
      min-height: 290px;
      font-family: var(--font-mono);
      font-size: 12px;
      line-height: 1.5;
      padding: 10px 12px;
    }

    .instructions-footer {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      padding-top: 8px;
      border-top: 1px solid var(--border);
    }

    .instructions-meta {
      display: flex;
      align-items: center;
      gap: 10px;
      flex-wrap: wrap;
      font-size: 11.5px;
      color: var(--text-muted);
    }

    .instructions-actions {
      display: flex;
      align-items: center;
      gap: 6px;
      flex-shrink: 0;
    }

    .drawer-ai-box {
      margin-bottom: 12px;
      padding: 8px 10px;
      border-radius: var(--radius-xs);
      background: var(--accent-tint);
      border: 1px solid var(--border);
    }

    .drawer-ai-label {
      font-size: 10.5px;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.04em;
      color: var(--accent);
      margin-bottom: 3px;
    }

    .drawer-ai-text {
      font-size: 11.5px;
      color: var(--text);
      white-space: pre-wrap;
      word-break: break-word;
      line-height: 1.45;
    }

    .field-label-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
    }

    .char-counter {
      font-size: 10.5px;
      color: var(--text-muted);
      font-variant-numeric: tabular-nums;
      white-space: nowrap;
    }

    .char-counter.is-limit {
      color: var(--danger);
      font-weight: 600;
    }

    .modal-title-wrap {
      display: flex;
      align-items: center;
      gap: 8px;
      min-width: 0;
      flex-wrap: wrap;
    }

    .mobile-quick-row {
      display: none;
      align-items: center;
      gap: 6px;
      margin-bottom: 8px;
    }

    .srv-meta {
      font-size: 12px;
      color: var(--text-secondary);
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
      display: flex;
      align-items: center;
    }

    .group-tag {
      display: inline-flex;
      align-items: center;
      padding: 1px 6px;
      border-radius: 3px;
      background: var(--surface-subtle);
      border: 1px solid var(--border);
      color: var(--text-secondary);
      font-size: 11px;
      font-weight: 500;
      white-space: nowrap;
      max-width: 90px;
      overflow: hidden;
      text-overflow: ellipsis;
    }

    /* Semantic Status Chips */
    .status-chip {
      display: inline-flex;
      align-items: center;
      gap: 5px;
      padding: 2px 7px;
      border-radius: 999px;
      font-size: 11px;
      font-weight: 600;
      white-space: nowrap;
      border: 1px solid transparent;
      line-height: 1.2;
    }

    .chip-dot {
      width: 5px;
      height: 5px;
      border-radius: 50%;
      flex-shrink: 0;
    }

    .status-chip-ok {
      background: var(--success-tint);
      color: var(--success);
      border-color: rgba(21, 128, 61, 0.2);
    }
    .status-chip-ok .chip-dot {
      background: var(--success);
    }

    .status-chip-warn {
      background: var(--warn-tint);
      color: var(--warn);
      border-color: rgba(180, 83, 9, 0.2);
    }
    .status-chip-warn .chip-dot {
      background: var(--warn);
    }

    .status-chip-danger {
      background: var(--danger-tint);
      color: var(--danger);
      border-color: rgba(185, 28, 28, 0.2);
    }
    .status-chip-danger .chip-dot {
      background: var(--danger);
    }

    .status-chip-muted {
      background: var(--surface-subtle);
      color: var(--text-muted);
      border-color: var(--border);
    }
    .status-chip-muted .chip-dot {
      background: var(--text-muted);
    }

    /* Fallback classes */
    .status-ok { color: var(--success); font-weight: 600; }
    .status-warn { color: var(--warn); font-weight: 600; }
    .status-danger { color: var(--danger); font-weight: 600; }
    .status-muted { color: var(--text-secondary); font-weight: 500; }

    /* Transport Badge */
    .transport-badge {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      font-family: var(--font-mono);
      font-size: 11px;
      color: var(--text-secondary);
      background: var(--surface-subtle);
      border: 1px solid var(--border);
      border-radius: 3px;
      padding: 1px 6px;
    }

    .transport-sep {
      color: var(--border-strong);
    }

    .row-actions {
      display: flex;
      align-items: center;
      justify-content: flex-end;
      gap: 4px;
      flex-wrap: nowrap;
    }

    .btn-delete {
      color: var(--text-muted);
      min-height: 26px;
      padding: 0 6px;
      font-size: 11.5px;
    }

    .btn-delete:hover:not(:disabled) {
      background: var(--danger-tint) !important;
      color: var(--danger) !important;
      border-color: rgba(185, 28, 28, 0.2) !important;
    }

    .empty-state {
      padding: 36px 20px;
      text-align: center;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
    }

    .empty-icon-wrap {
      width: 44px;
      height: 44px;
      border-radius: 8px;
      background: var(--surface-subtle);
      border: 1px solid var(--border);
      display: inline-flex;
      align-items: center;
      justify-content: center;
      margin-bottom: 10px;
      color: var(--text-muted);
    }

    .empty-title {
      margin: 0 0 4px;
      font-size: 14px;
      font-weight: 700;
      color: var(--text);
    }

    .empty-desc {
      margin: 0 0 14px;
      font-size: 12px;
      color: var(--text-secondary);
      max-width: 360px;
      line-height: 1.45;
    }

    /* Modals & Slide-over Drawer */
    @keyframes backdrop-in {
      from { opacity: 0; }
      to { opacity: 1; }
    }

    @keyframes modal-in {
      from { opacity: 0; transform: scale(0.97) translateY(-6px); }
      to { opacity: 1; transform: scale(1) translateY(0); }
    }

    @keyframes drawer-in {
      from { transform: translateX(100%); }
      to { transform: translateX(0); }
    }

    .backdrop {
      position: fixed;
      inset: 0;
      background: var(--backdrop);
      display: grid;
      place-items: center;
      padding: 16px;
      z-index: 50;
      overflow-y: auto;
      animation: backdrop-in 150ms ease-out;
    }

    .modal {
      width: 100%;
      max-width: 520px;
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: var(--radius);
      box-shadow: var(--shadow-lg);
      padding: 14px 18px;
      max-height: 92vh;
      overflow-y: auto;
      animation: modal-in 180ms cubic-bezier(0.16, 1, 0.3, 1);
    }

    .form-section-title {
      font-size: 10.5px;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.05em;
      color: var(--text-muted);
      margin: 8px 0 4px;
      padding-bottom: 2px;
      border-bottom: 1px dashed var(--border);
    }

    .modal .field {
      margin-bottom: 8px;
      gap: 3px;
    }

    .modal .input,
    .modal .select {
      min-height: 32px;
      padding: 5px 8px;
      font-size: 12px;
    }

    .modal .textarea {
      min-height: 48px;
      padding: 5px 8px;
      font-size: 12px;
    }

    .modal-sm {
      max-width: 380px;
    }

    .modal-md {
      max-width: 460px;
    }

    .modal-footer-split {
      justify-content: space-between;
    }

    .modal-footer-right {
      display: flex;
      align-items: center;
      gap: 8px;
      margin-left: auto;
    }

    .modal-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      margin-bottom: 10px;
      padding-bottom: 8px;
      border-bottom: 1px solid var(--border);
    }

    .modal-title {
      margin: 0;
      font-size: 14.5px;
      font-weight: 700;
    }

    .modal-footer {
      display: flex;
      align-items: center;
      justify-content: flex-end;
      gap: 8px;
      margin-top: 10px;
      padding-top: 10px;
      border-top: 1px solid var(--border);
    }

    .drawer-backdrop {
      position: fixed;
      inset: 0;
      background: var(--backdrop);
      backdrop-filter: blur(4px);
      -webkit-backdrop-filter: blur(4px);
      display: flex;
      justify-content: flex-end;
      z-index: 55;
      animation: backdrop-in 150ms ease-out;
    }

    .drawer {
      width: 100%;
      max-width: 500px;
      height: 100%;
      background: var(--surface);
      border-left: 1px solid var(--border);
      box-shadow: var(--shadow-lg);
      display: flex;
      flex-direction: column;
      animation: drawer-in 220ms cubic-bezier(0.16, 1, 0.3, 1);
    }

    .drawer-head {
      padding: 12px 16px;
      border-bottom: 1px solid var(--border);
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
    }

    .drawer-body {
      padding: 12px 16px 20px;
      overflow-y: auto;
      flex: 1;
    }

    .tool-item, .log-item {
      padding: 10px 0;
      border-bottom: 1px solid var(--border);
    }

    .tool-item:last-child, .log-item:last-child {
      border-bottom: none;
    }

    .tool-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
    }

    .schema-pre {
      margin: 6px 0 0;
      padding: 8px 10px;
      border-radius: var(--radius-xs);
      background: var(--surface-subtle);
      border: 1px solid var(--border);
      font-family: var(--font-mono);
      font-size: 11.5px;
      line-height: 1.45;
      max-height: 320px;
      overflow-y: auto;
      overflow-x: auto;
      white-space: pre-wrap;
      word-break: break-word;
    }

    .schema-pre::-webkit-scrollbar {
      width: 5px;
      height: 5px;
    }

    .schema-pre::-webkit-scrollbar-thumb {
      background: var(--border-strong);
      border-radius: 3px;
    }

    .r2-viewer {
      margin-top: 6px;
      padding: 8px 10px;
      background: var(--surface-subtle);
      border: 1px solid var(--border);
      border-radius: var(--radius-xs);
    }

    .r2-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      margin-bottom: 6px;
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

    @media (max-width: 640px) {
      .mobile-hidden {
        display: none !important;
      }
      .workspace {
        padding: 12px;
      }
      .topbar {
        padding: 10px 12px;
        gap: 8px;
      }
      .topbar-title {
        font-size: 13.5px;
      }
      .kpi-grid {
        grid-template-columns: 1fr;
        gap: 10px;
        margin-bottom: 14px;
      }
      .toolbar {
        flex-direction: column;
        align-items: stretch;
        gap: 8px;
      }
      .search-wrap {
        width: 100%;
        max-width: none;
      }
      .segmented {
        width: 100%;
        display: flex;
        overflow-x: auto;
        -webkit-overflow-scrolling: touch;
      }
      .seg-btn {
        flex: 1;
        min-height: 44px;
        justify-content: center;
        text-align: center;
        padding: 8px 10px;
      }
      .mobile-groups {
        padding: 4px 0 8px;
        gap: 6px;
        overflow-x: auto;
        -webkit-overflow-scrolling: touch;
      }
      .mobile-groups .seg-btn {
        border: 1px solid var(--border);
        background: var(--surface);
        color: var(--text-secondary);
        white-space: nowrap;
        flex: 0 0 auto;
        padding: 0 14px;
        min-height: 40px;
      }
      .mobile-groups .seg-btn.active {
        background: var(--accent-tint);
        border-color: var(--accent);
        color: var(--accent);
      }
      .group-btn {
        min-height: 42px;
        padding: 8px 14px;
      }
      .server-row {
        padding: 14px 12px;
      }
      .row-actions {
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: 8px;
        width: 100%;
        margin-top: 6px;
      }
      .row-actions .btn {
        min-height: 44px;
        justify-content: center;
      }
      .modal {
        padding: 16px 14px;
        max-height: 94vh;
      }
      .modal-footer {
        flex-direction: column-reverse;
        gap: 8px;
      }
      .modal-footer-right {
        width: 100%;
        flex-direction: column-reverse;
        margin-left: 0;
      }
      .modal-footer .btn {
        width: 100%;
        min-height: 44px;
      }
      .mobile-quick-row .btn {
        flex: 1;
        min-height: 40px;
      }
      .instructions-actions {
        width: 100%;
      }
      .instructions-actions .btn {
        flex: 1;
        min-height: 44px;
      }
      .group-context-banner {
        flex-direction: column;
        align-items: stretch;
      }
      .group-context-banner .btn {
        align-self: flex-start;
        min-height: 36px;
      }
      .drawer {
        max-width: 100%;
        width: 100%;
      }
      .drawer-head {
        padding: 14px 16px;
      }
      .drawer-body {
        padding: 14px 16px 24px;
      }
      .input, .select {
        min-height: 44px;
        font-size: 14px;
      }
      .textarea {
        font-size: 14px;
      }
      .toast-region {
        bottom: 12px;
        right: 12px;
        left: 12px;
        max-width: none;
      }
    }

    @media (max-width: 960px) {
      .mobile-only {
        display: inline-flex;
      }
      .mobile-quick-row {
        display: flex;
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
      .gateway-url-row {
        flex-direction: column;
        align-items: stretch;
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
      .kpi-grid {
        grid-template-columns: repeat(2, 1fr);
      }
      .grid-2 {
        grid-template-columns: 1fr;
      }
      .btn {
        min-height: 36px;
      }
      .btn-sm {
        min-height: 30px;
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
  <div id="auth-topbar" class="auth-topbar">
    <button id="auth-theme-toggle-btn" class="btn btn-ghost btn-sm theme-toggle" type="button" aria-label="Toggle theme" title="Toggle dark/light theme">
      <span class="theme-icon-wrap" aria-hidden="true"></span>
      <span class="theme-label">Theme</span>
    </button>
  </div>

  <!-- Loading State -->
  <main id="loading-view" class="auth-screen">
    <div class="auth-card" style="text-align: center;">
      <div class="auth-brand-wrap" style="justify-content: center; margin-bottom: 12px;">
        <svg class="brand-icon auth-logo spin-pulse" width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <polygon points="12 2 21 7 21 17 12 22 3 17 3 7 12 2"></polygon>
          <circle cx="12" cy="12" r="3"></circle>
        </svg>
      </div>
      <h1 class="auth-brand" style="margin-bottom: 8px;">mcp-nexus</h1>
      <p class="auth-subtitle" style="margin-bottom: 0;">Checking admin session…</p>
    </div>
  </main>

  <!-- First-Run Setup View -->
  <main id="setup-view" class="auth-screen hidden">
    <form id="setup-form" class="auth-card">
      <div class="auth-brand-wrap">
        <svg class="brand-icon auth-logo" width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <polygon points="12 2 21 7 21 17 12 22 3 17 3 7 12 2"></polygon>
          <circle cx="12" cy="12" r="3"></circle>
        </svg>
        <h1 class="auth-brand">mcp-nexus Setup</h1>
      </div>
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
      <div class="auth-brand-wrap">
        <svg class="brand-icon auth-logo" width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <polygon points="12 2 21 7 21 17 12 22 3 17 3 7 12 2"></polygon>
          <circle cx="12" cy="12" r="3"></circle>
        </svg>
        <h1 class="auth-brand">mcp-nexus</h1>
      </div>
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
      <div class="auth-brand-wrap">
        <svg class="brand-icon auth-logo" width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <polygon points="12 2 21 7 21 17 12 22 3 17 3 7 12 2"></polygon>
          <circle cx="12" cy="12" r="3"></circle>
        </svg>
        <h1 id="unconfigured-title" class="auth-brand">Admin Auth Not Configured</h1>
      </div>
      <p id="unconfigured-subtitle" class="auth-subtitle">Set ADMIN_PASSWORD and ENCRYPTION_KEY in your environment secrets to unlock the Control Panel.</p>
      <button id="unconfigured-retry-btn" class="btn btn-primary hidden" type="button" style="width: 100%; margin-top: 12px">Check Status Again</button>
    </div>
  </main>

  <!-- Authenticated Control Panel -->
  <div id="dashboard-view" class="app-shell hidden">
    <aside class="sidebar" aria-label="Groups navigation">
      <div>
        <div class="sidebar-brand">
          <svg class="brand-icon" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <polygon points="12 2 21 7 21 17 12 22 3 17 3 7 12 2"></polygon>
            <circle cx="12" cy="12" r="3"></circle>
          </svg>
          <span>mcp-nexus</span>
        </div>
        <div class="nav-section-row">
          <div class="nav-section-title">Groups</div>
          <button id="add-group-btn" class="nav-add-btn" type="button" aria-label="Add new group">+ Add</button>
        </div>
        <nav id="sidebar-groups" class="group-nav"></nav>
        <div class="nav-divider"></div>
        <div class="nav-section-title" style="padding: 2px 6px 4px;">Gateway</div>
        <button id="nav-instructions-btn" class="nav-item-btn" type="button" aria-label="Master AI Instructions">
          <span class="nav-item-left">
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path><polyline points="14 2 14 8 20 8"></polyline><line x1="8" y1="13" x2="16" y2="13"></line><line x1="8" y1="17" x2="13" y2="17"></line></svg>
            <span class="group-name">AI Instructions</span>
          </span>
          <span id="nav-instructions-badge" class="nav-status-pill">Empty</span>
        </button>
      </div>
      <div class="sidebar-footer">
        <button id="sidebar-theme-toggle-btn" class="btn btn-ghost theme-toggle" type="button" aria-label="Toggle theme" style="justify-content: flex-start;">
          <span class="theme-icon-wrap" aria-hidden="true"></span>
          <span class="theme-label">Theme</span>
        </button>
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
          <button id="theme-toggle-btn" class="btn btn-ghost theme-toggle" type="button" aria-label="Toggle theme" title="Toggle dark/light theme">
            <span class="theme-icon-wrap" aria-hidden="true"></span>
            <span class="theme-label mobile-hidden">Theme</span>
          </button>
          <button id="mobile-logs-btn" class="btn mobile-only" type="button">Logs</button>
          <button id="mobile-logout-btn" class="btn btn-ghost mobile-only" type="button">Sign Out</button>
          <button id="add-mcp-btn" class="btn btn-primary" type="button">+ Add MCP</button>
        </div>
      </header>

      <main class="workspace">
        <div id="servers-workspace">
          <section class="gateway-bar gateway-hub" aria-label="Master MCP endpoint">
            <div class="gateway-hub-header">
              <div class="gateway-title-wrap">
                <span class="gateway-label">Master MCP Gateway</span>
                <span class="gw-status-badge"><span class="status-dot"></span> Ready</span>
              </div>
              <div class="segmented" role="tablist" aria-label="Endpoint protocol">
                <button id="gw-tab-mcp" class="seg-btn active" type="button">Streamable HTTP</button>
                <button id="gw-tab-sse" class="seg-btn" type="button">SSE</button>
              </div>
            </div>
            <div class="gateway-url-row">
              <code id="gateway-url-display" class="gateway-url-box" title="Click to select all">—</code>
              <div class="gateway-actions">
                <button id="toggle-secret-btn" class="btn btn-sm" type="button">
                  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path><circle cx="12" cy="12" r="3"></circle></svg>
                  <span>Show URL</span>
                </button>
                <button id="copy-gateway-btn" class="btn btn-sm btn-primary" type="button">
                  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path></svg>
                  <span>Copy URL</span>
                </button>
              </div>
            </div>
            <div class="gateway-hub-footer">
              <span class="compat-label">Client Compatibility:</span>
              <div class="compat-pills">
                <span class="compat-pill">Claude Desktop</span>
                <span class="compat-pill">Cursor</span>
                <span class="compat-pill">Windsurf</span>
                <span class="compat-pill">Cline</span>
                <span class="compat-pill">Continue</span>
                <span class="compat-pill">OpenAI Agents</span>
              </div>
            </div>
          </section>

          <div id="oauth-fallback-banner" class="alert alert-info hidden">
            <span id="oauth-fallback-text">Popup blocked by browser. </span>
            <a id="oauth-fallback-link" href="#" target="_top" style="font-weight: 700; color: inherit;">Open Authorization Page</a>
          </div>

          <div class="kpi-grid tabular" aria-label="Gateway Metrics">
            <div class="kpi-card">
              <div class="kpi-label">Connected Servers</div>
              <div class="kpi-value-wrap">
                <span id="stat-servers" class="kpi-value">0</span>
                <span class="kpi-badge kpi-badge-neutral">Registered</span>
              </div>
            </div>
            <div class="kpi-card">
              <div class="kpi-label">Active Groups</div>
              <div class="kpi-value-wrap">
                <span id="stat-groups" class="kpi-value">0</span>
                <span class="kpi-badge kpi-badge-neutral">Namespaces</span>
              </div>
            </div>
            <div class="kpi-card">
              <div class="kpi-label">Cached Tools</div>
              <div class="kpi-value-wrap">
                <span id="stat-tools" class="kpi-value">0</span>
                <span class="kpi-badge kpi-badge-info">Ready</span>
              </div>
            </div>
            <div class="kpi-card">
              <div class="kpi-label">OAuth Security</div>
              <div class="kpi-value-wrap">
                <span id="stat-oauth" class="kpi-value">0</span>
                <span id="stat-oauth-badge" class="kpi-badge kpi-badge-success">Encrypted</span>
              </div>
            </div>
          </div>

          <div class="mobile-quick-row">
            <button id="mobile-add-group-btn" class="btn btn-sm" type="button">+ Add Group</button>
            <button id="mobile-instructions-btn" class="btn btn-sm" type="button">
              <span>AI Instructions</span>
              <span id="mobile-instructions-badge" class="nav-status-pill">Empty</span>
            </button>
          </div>
          <div id="mobile-groups" class="mobile-groups"></div>

          <div id="group-context-banner" class="group-context-banner hidden" aria-label="Selected group identity"></div>

          <div class="toolbar">
            <div class="search-wrap">
              <input id="search-input" class="input" type="search" placeholder="Search alias, 5-char ID, group, URL, or tool…" aria-label="Search MCP servers" />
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
        </div>

        <section id="instructions-view" class="hidden" aria-label="Master AI Instructions">
          <div class="instructions-panel">
            <div class="instructions-head">
              <div>
                <div class="instructions-title-row">
                  <h2 class="instructions-title">Master AI Instructions</h2>
                  <span id="instructions-status-badge" class="nav-status-pill">Empty</span>
                </div>
                <p class="instructions-sub">
                  Define global routing guidelines delivered automatically to AI agents via MCP <span class="mono">initialize.instructions</span> and prepended as <span class="mono">[Master Gateway Instruction]</span> in <span class="mono">list_mcps</span>.
                </p>
              </div>
              <button id="instructions-back-btn" class="btn btn-sm" type="button">Back to Servers</button>
            </div>
            <div id="instructions-error" class="alert alert-error hidden"></div>
            <div class="field" style="margin-bottom: 0;">
              <div class="field-label-row">
                <label class="field-label" for="master-instruction-input">Gateway Entry Prompt &amp; Rules</label>
                <span id="master-instruction-counter" class="char-counter">0 / 10,000</span>
              </div>
              <textarea id="master-instruction-input" class="textarea instructions-textarea" maxlength="10000" placeholder="Example: Always call list_mcps first. Use short 5-character IDs when targeting servers with call_tool. Prefer servers in the 'Research' group for web lookups and 'GitHub' group for code changes."></textarea>
            </div>
            <div class="instructions-footer">
              <div class="instructions-meta">
                <span id="master-instruction-updated" class="tabular">Last updated: Never</span>
              </div>
              <div class="instructions-actions">
                <button id="reload-instructions-btn" class="btn btn-sm" type="button">Reload</button>
                <button id="save-instructions-btn" class="btn btn-sm btn-primary" type="button">Save Master Instruction</button>
              </div>
            </div>
          </div>
        </section>
      </main>
    </div>
  </div>

  <!-- Add / Edit Server Modal -->
  <div id="server-modal-backdrop" class="backdrop hidden" role="dialog" aria-modal="true" aria-labelledby="server-modal-title">
    <form id="server-form" class="modal">
      <div class="modal-head">
        <div class="modal-title-wrap">
          <h2 id="server-modal-title" class="modal-title">Add MCP Server</h2>
          <button id="srv-short-id-pill" class="short-id-badge hidden" type="button" title="Copy 5-character unique ID" aria-label="Copy unique server ID"></button>
        </div>
        <button id="close-server-modal" class="btn btn-ghost btn-sm" type="button">Close</button>
      </div>
      <div id="modal-error" class="alert alert-error hidden"></div>

      <div class="form-section-title">General Configuration</div>
      <div class="grid-2">
        <div class="field">
          <label class="field-label" for="srv-alias">Alias</label>
          <input id="srv-alias" class="input" type="text" required pattern="[A-Za-z0-9_\\-]+" placeholder="github" />
        </div>
        <div class="field">
          <label class="field-label" for="srv-group">Group</label>
          <select id="srv-group" class="select" aria-label="Select group">
            <option value="General">General</option>
          </select>
        </div>
      </div>

      <div class="form-section-title" style="margin-top: 10px;">Remote Endpoint &amp; Transport</div>
      <div class="field">
        <label class="field-label" for="srv-url">Remote MCP URL</label>
        <input id="srv-url" class="input mono" type="url" required placeholder="https://mcp.example.com/mcp" />
      </div>

      <div class="field">
        <label class="field-label" for="srv-transport">Transport</label>
        <select id="srv-transport" class="select">
          <option value="auto">Auto (Streamable HTTP then SSE)</option>
          <option value="streamable-http">Streamable HTTP</option>
          <option value="sse">SSE</option>
        </select>
      </div>

      <div class="form-section-title" style="margin-top: 10px;">AI Identity &amp; Guidance</div>
      <div class="field">
        <div class="field-label-row">
          <label class="field-label" for="srv-desc">Description (optional)</label>
          <span id="srv-desc-counter" class="char-counter">0 / 500</span>
        </div>
        <textarea id="srv-desc" class="textarea" rows="2" maxlength="500" placeholder="Short summary of what this MCP server provides"></textarea>
      </div>
      <div class="field">
        <div class="field-label-row">
          <label class="field-label" for="srv-ai-instruction">AI Instruction (optional)</label>
          <span id="srv-ai-counter" class="char-counter">0 / 2000</span>
        </div>
        <textarea id="srv-ai-instruction" class="textarea" rows="3" maxlength="2000" placeholder="When, why, and how AI agents should use this MCP server…"></textarea>
      </div>

      <div class="form-section-title" style="margin-top: 14px;">Authentication &amp; Security</div>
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
            <button id="copy-callback-btn" class="btn btn-sm btn-icon" type="button" title="Copy redirect callback URL">
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path></svg>
              <span>Copy</span>
            </button>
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

  <!-- Add / Edit Group Identity Modal -->
  <div id="group-modal-backdrop" class="backdrop hidden" role="dialog" aria-modal="true" aria-labelledby="group-modal-title">
    <form id="group-form" class="modal modal-md">
      <div class="modal-head">
        <h2 id="group-modal-title" class="modal-title">Add Group</h2>
        <button id="close-group-modal" class="btn btn-ghost btn-sm" type="button">Close</button>
      </div>
      <div id="group-modal-error" class="alert alert-error hidden"></div>
      <div class="field">
        <label class="field-label" for="grp-name">Group Name</label>
        <input id="grp-name" class="input" type="text" required maxlength="40" placeholder="e.g. Research, DevTools, Finance" />
        <span id="grp-name-hint" class="field-hint hidden">The default "General" group cannot be renamed or deleted.</span>
      </div>
      <div class="field">
        <div class="field-label-row">
          <label class="field-label" for="grp-desc">Group Description (optional)</label>
          <span id="grp-desc-counter" class="char-counter">0 / 500</span>
        </div>
        <textarea id="grp-desc" class="textarea" rows="2" maxlength="500" placeholder="What servers belong in this group?"></textarea>
      </div>
      <div class="field">
        <div class="field-label-row">
          <label class="field-label" for="grp-ai-instruction">Group AI Instruction (optional)</label>
          <span id="grp-ai-counter" class="char-counter">0 / 2000</span>
        </div>
        <textarea id="grp-ai-instruction" class="textarea" rows="4" maxlength="2000" placeholder="When, why, and how AI agents should use the MCP servers inside this group…"></textarea>
      </div>
      <div class="modal-footer modal-footer-split">
        <button id="delete-group-btn" class="btn btn-ghost btn-delete hidden" type="button">Delete Group</button>
        <div class="modal-footer-right">
          <button id="cancel-group-modal" class="btn" type="button">Cancel</button>
          <button id="save-group-btn" class="btn btn-primary" type="submit">Save Group</button>
        </div>
      </div>
    </form>
  </div>

  <!-- Delete Group Confirmation Modal -->
  <div id="delete-group-modal-backdrop" class="backdrop hidden" role="dialog" aria-modal="true" aria-labelledby="delete-group-modal-title">
    <div class="modal modal-sm">
      <div class="modal-head">
        <h2 id="delete-group-modal-title" class="modal-title">Delete Group</h2>
      </div>
      <p id="delete-group-confirm-text" style="margin: 0 0 16px; color: var(--text-secondary);"></p>
      <div class="modal-footer">
        <button id="cancel-delete-group-btn" class="btn" type="button">Cancel</button>
        <button id="confirm-delete-group-btn" class="btn btn-danger" type="button">Delete Group</button>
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

      var THEME_KEY = "mcp_nexus_theme";
      var SUN_SVG = '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="5"></circle><line x1="12" y1="1" x2="12" y2="3"></line><line x1="12" y1="21" x2="12" y2="23"></line><line x1="4.22" y1="4.22" x2="5.64" y2="5.64"></line><line x1="18.36" y1="18.36" x2="19.78" y2="19.78"></line><line x1="1" y1="12" x2="3" y2="12"></line><line x1="21" y1="12" x2="23" y2="12"></line><line x1="4.22" y1="19.78" x2="5.64" y2="18.36"></line><line x1="18.36" y1="5.64" x2="19.78" y2="4.22"></line></svg>';
      var MOON_SVG = '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"></path></svg>';
      var COPY_ICON_SVG = '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path></svg>';
      var CHECK_ICON_SVG = '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12"></polyline></svg>';
      var EYE_ICON_SVG = '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path><circle cx="12" cy="12" r="3"></circle></svg>';
      var EYE_OFF_ICON_SVG = '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"></path><line x1="1" y1="1" x2="23" y2="23"></line></svg>';

      function getStoredTheme() {
        try {
          return localStorage.getItem(THEME_KEY);
        } catch (_) {
          return null;
        }
      }

      function setStoredTheme(theme) {
        try {
          if (theme) {
            localStorage.setItem(THEME_KEY, theme);
          } else {
            localStorage.removeItem(THEME_KEY);
          }
        } catch (_) {}
      }

      function getSystemTheme() {
        try {
          if (window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches) {
            return "dark";
          }
        } catch (_) {}
        return "light";
      }

      function getEffectiveTheme() {
        var stored = getStoredTheme();
        if (stored === "dark" || stored === "light") return stored;
        return getSystemTheme();
      }

      function applyTheme(theme) {
        document.documentElement.setAttribute("data-theme", theme);
        var isDark = theme === "dark";
        var icon = isDark ? SUN_SVG : MOON_SVG;
        var label = isDark ? "Light Mode" : "Dark Mode";

        document.querySelectorAll(".theme-icon-wrap").forEach(function (node) {
          node.innerHTML = icon;
        });
        document.querySelectorAll(".theme-label").forEach(function (node) {
          node.textContent = label;
        });
      }

      function toggleTheme() {
        var current = document.documentElement.getAttribute("data-theme") || getEffectiveTheme();
        var next = current === "dark" ? "light" : "dark";
        setStoredTheme(next);
        applyTheme(next);
      }

      // Synchronously apply theme on init
      applyTheme(getEffectiveTheme());

      var PENCIL_ICON_SVG = '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 20h9"></path><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"></path></svg>';

      var state = {
        overview: null,
        servers: [],
        groups: [],
        selectedGroup: "",
        activeView: "servers",
        authFilter: "",
        searchQuery: "",
        gatewayProtocol: "mcp",
        showSecretUrl: false,
        modalMode: "create",
        editingAlias: null,
        editingShortId: null,
        modalAuthType: "none",
        deleteTargetAlias: null,
        groupModalMode: "create",
        editingGroupName: null,
        deleteTargetGroup: null,
        masterInstructionLoaded: false,
        masterInstruction: "",
        masterInstructionUpdatedAt: null,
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

      async function copyTextSafe(text) {
        if (!text) return false;
        try {
          if (navigator.clipboard && navigator.clipboard.writeText) {
            await navigator.clipboard.writeText(text);
            return true;
          }
        } catch (_) {}
        try {
          var ta = document.createElement("textarea");
          ta.value = text;
          ta.setAttribute("readonly", "");
          ta.style.position = "fixed";
          ta.style.opacity = "0";
          document.body.appendChild(ta);
          ta.select();
          var ok = document.execCommand("copy");
          document.body.removeChild(ta);
          return ok;
        } catch (_) {
          return false;
        }
      }

      function updateCharCounter(inputId, counterId, maxLen) {
        var input = el(inputId);
        var counter = el(counterId);
        if (!input || !counter) return;
        var len = (input.value || "").length;
        counter.textContent = len.toLocaleString() + " / " + maxLen.toLocaleString();
        counter.classList.toggle("is-limit", len >= maxLen);
      }

      function formatUpdatedAt(ts) {
        if (!ts) return "Never";
        try {
          var d = new Date(ts);
          if (isNaN(d.getTime())) return String(ts);
          return d.toLocaleString();
        } catch (_) {
          return String(ts);
        }
      }

      function renderInstructionsBadge() {
        var has = Boolean(
          (state.overview && (state.overview.hasMasterInstruction || (state.overview.stats && state.overview.stats.hasMasterInstruction))) ||
          (state.masterInstructionLoaded && state.masterInstruction && state.masterInstruction.trim().length > 0)
        );
        ["nav-instructions-badge", "instructions-status-badge", "mobile-instructions-badge"].forEach(function (id) {
          var badge = el(id);
          if (!badge) return;
          badge.textContent = has ? "Active" : "Empty";
          badge.classList.toggle("is-active", has);
        });
      }

      function switchWorkspaceView(view) {
        state.activeView = view === "instructions" ? "instructions" : "servers";
        var isInstr = state.activeView === "instructions";
        el("servers-workspace").classList.toggle("hidden", isInstr);
        el("instructions-view").classList.toggle("hidden", !isInstr);
        el("nav-instructions-btn").classList.toggle("active", isInstr);
        var mobInstr = el("mobile-instructions-btn");
        if (mobInstr) mobInstr.classList.toggle("btn-primary", isInstr);
        if (isInstr) {
          el("workspace-title").textContent = "Master AI Instructions";
          if (!state.masterInstructionLoaded) {
            void loadMasterInstructions(false);
          }
        } else {
          el("workspace-title").textContent = state.selectedGroup
            ? "Groups / " + state.selectedGroup
            : "All MCPs";
        }
        renderGroupNavigation();
      }

      async function loadMasterInstructions(forceToast) {
        setBanner("instructions-error", "");
        var reloadBtn = el("reload-instructions-btn");
        if (reloadBtn) reloadBtn.disabled = true;
        try {
          var res = await apiFetch("/api/admin/instructions");
          state.masterInstructionLoaded = true;
          state.masterInstruction = typeof res.masterInstruction === "string" ? res.masterInstruction : "";
          state.masterInstructionUpdatedAt = res.updatedAt || null;
          el("master-instruction-input").value = state.masterInstruction;
          el("master-instruction-updated").textContent = "Last updated: " + formatUpdatedAt(state.masterInstructionUpdatedAt);
          updateCharCounter("master-instruction-input", "master-instruction-counter", 10000);
          if (state.overview) {
            var has = state.masterInstruction.trim().length > 0;
            state.overview.hasMasterInstruction = has;
            if (state.overview.stats) state.overview.stats.hasMasterInstruction = has;
          }
          renderInstructionsBadge();
          if (forceToast) showToast("Reloaded Master AI Instructions.");
        } catch (err) {
          setBanner("instructions-error", err.message);
        } finally {
          if (reloadBtn) reloadBtn.disabled = false;
        }
      }

      async function saveMasterInstructions() {
        setBanner("instructions-error", "");
        var saveBtn = el("save-instructions-btn");
        saveBtn.disabled = true;
        var text = el("master-instruction-input").value || "";
        try {
          var res = await apiFetch("/api/admin/instructions", {
            method: "PUT",
            body: JSON.stringify({ masterInstruction: text })
          });
          state.masterInstructionLoaded = true;
          state.masterInstruction = typeof res.masterInstruction === "string" ? res.masterInstruction : text;
          state.masterInstructionUpdatedAt = res.updatedAt || new Date().toISOString();
          el("master-instruction-input").value = state.masterInstruction;
          el("master-instruction-updated").textContent = "Last updated: " + formatUpdatedAt(state.masterInstructionUpdatedAt);
          updateCharCounter("master-instruction-input", "master-instruction-counter", 10000);
          if (state.overview) {
            var has = state.masterInstruction.trim().length > 0;
            state.overview.hasMasterInstruction = has;
            if (state.overview.stats) state.overview.stats.hasMasterInstruction = has;
          }
          renderInstructionsBadge();
          showToast("Saved Master AI Instructions.");
        } catch (err) {
          setBanner("instructions-error", err.message);
        } finally {
          saveBtn.disabled = false;
        }
      }

      function showScreen(name) {
        ["loading-view", "setup-view", "login-view", "unconfigured-view", "dashboard-view"].forEach(function (id) {
          el(id).classList.add("hidden");
        });
        el(name + "-view").classList.remove("hidden");
        var authTopbar = el("auth-topbar");
        if (authTopbar) {
          authTopbar.classList.toggle("hidden", name === "dashboard");
        }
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
        var overviewGroups = (state.overview && Array.isArray(state.overview.groups)) ? state.overview.groups : null;
        state.groups = overviewGroups || results[1].groups || [];
        renderDashboard();
      }

      function renderDashboard() {
        var stats = (state.overview && state.overview.stats) || {};
        el("stat-servers").textContent = String(stats.totalServers || 0);
        el("stat-groups").textContent = String(stats.totalGroups || 0);
        el("stat-tools").textContent = String(stats.totalTools || 0);
        el("stat-oauth").textContent = String(stats.oauthPendingCount || 0);

        var oauthBadge = el("stat-oauth-badge");
        if (oauthBadge) {
          if (stats.oauthPendingCount > 0) {
            oauthBadge.textContent = "Action Needed";
            oauthBadge.className = "kpi-badge kpi-badge-warn";
          } else {
            oauthBadge.textContent = "Encrypted";
            oauthBadge.className = "kpi-badge kpi-badge-success";
          }
        }

        if (state.activeView === "instructions") {
          el("workspace-title").textContent = "Master AI Instructions";
        } else {
          el("workspace-title").textContent = state.selectedGroup
            ? "Groups / " + state.selectedGroup
            : "All MCPs";
        }

        renderInstructionsBadge();
        renderGatewayBar();
        renderGroupNavigation();
        renderGroupContextBanner();
        renderServersList();
        renderGroupSelect(el("srv-group").value);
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
        var toggleBtn = el("toggle-secret-btn");
        if (toggleBtn) {
          toggleBtn.innerHTML = (state.showSecretUrl ? EYE_OFF_ICON_SVG : EYE_ICON_SVG) + " <span>" + (state.showSecretUrl ? "Hide URL" : "Show URL") + "</span>";
        }
        el("gw-tab-mcp").classList.toggle("active", state.gatewayProtocol === "mcp");
        el("gw-tab-sse").classList.toggle("active", state.gatewayProtocol === "sse");
      }

      function createGroupButton(label, count, groupValue, mobile, grpObj) {
        var btn = document.createElement("button");
        btn.type = "button";
        btn.className = mobile ? "seg-btn" : "group-btn";
        if (state.activeView === "servers" && state.selectedGroup === groupValue) {
          btn.classList.add("active");
        }

        if (mobile) {
          btn.textContent = label + " (" + count + ")";
        } else {
          var nameWrap = document.createElement("span");
          nameWrap.className = "group-name-wrap";
          var nameSpan = document.createElement("span");
          nameSpan.className = "group-name";
          nameSpan.textContent = label;
          nameWrap.appendChild(nameSpan);
          if (grpObj && (grpObj.description || grpObj.ai_instruction)) {
            var metaDot = document.createElement("span");
            metaDot.className = "group-meta-dot";
            metaDot.title = "Has group description or AI instruction";
            metaDot.setAttribute("aria-hidden", "true");
            nameWrap.appendChild(metaDot);
          }
          var countSpan = document.createElement("span");
          countSpan.className = "tabular";
          countSpan.textContent = String(count);
          btn.appendChild(nameWrap);
          btn.appendChild(countSpan);
        }

        btn.addEventListener("click", function () {
          state.selectedGroup = groupValue;
          if (state.activeView !== "servers") {
            switchWorkspaceView("servers");
          }
          loadDashboard().catch(function (err) {
            setBanner("dashboard-error", err.message);
          });
        });

        if (mobile || !grpObj) return btn;

        var row = document.createElement("div");
        row.className = "group-item-row";
        row.appendChild(btn);

        var editBtn = document.createElement("button");
        editBtn.type = "button";
        editBtn.className = "group-edit-btn";
        editBtn.setAttribute("aria-label", "Edit group " + grpObj.name);
        editBtn.title = "Edit group identity & AI instruction";
        editBtn.innerHTML = PENCIL_ICON_SVG;
        editBtn.addEventListener("click", function (ev) {
          ev.stopPropagation();
          openGroupModal("edit", grpObj);
        });
        row.appendChild(editBtn);
        return row;
      }

      function renderGroupNavigation() {
        var total = (state.overview && state.overview.stats && state.overview.stats.totalServers) || 0;
        var side = el("sidebar-groups");
        var mob = el("mobile-groups");
        side.textContent = "";
        mob.textContent = "";

        side.appendChild(createGroupButton("All MCPs", total, "", false, null));
        mob.appendChild(createGroupButton("All", total, "", true, null));

        state.groups.forEach(function (grp) {
          side.appendChild(createGroupButton(grp.name, grp.count, grp.name, false, grp));
          mob.appendChild(createGroupButton(grp.name, grp.count, grp.name, true, grp));
        });
      }

      function renderGroupContextBanner() {
        var banner = el("group-context-banner");
        if (!banner) return;
        banner.textContent = "";
        if (!state.selectedGroup) {
          banner.classList.add("hidden");
          return;
        }
        var grp = state.groups.find(function (g) { return g.name === state.selectedGroup; });
        if (!grp) {
          banner.classList.add("hidden");
          return;
        }

        var hasContext = Boolean(
          (grp.description && grp.description.trim()) ||
          (grp.ai_instruction && grp.ai_instruction.trim())
        );

        banner.classList.remove("hidden");
        banner.classList.toggle("is-empty", !hasContext);

        var main = document.createElement("div");
        main.className = "group-context-main";

        var head = document.createElement("div");
        head.className = "group-context-head";
        var title = document.createElement("span");
        title.className = "group-context-title";
        title.textContent = grp.name;
        head.appendChild(title);
        if (grp.ai_instruction && grp.ai_instruction.trim()) {
          var aiBadge = document.createElement("span");
          aiBadge.className = "ai-badge";
          aiBadge.textContent = "AI";
          aiBadge.title = "Group AI instruction active";
          head.appendChild(aiBadge);
        }
        if (!hasContext) {
          var hint = document.createElement("span");
          hint.className = "field-hint";
          hint.textContent = "No group description or AI instruction yet.";
          head.appendChild(hint);
        }
        main.appendChild(head);

        if (grp.description && grp.description.trim()) {
          var desc = document.createElement("div");
          desc.className = "group-context-desc";
          desc.textContent = grp.description;
          main.appendChild(desc);
        }

        if (grp.ai_instruction && grp.ai_instruction.trim()) {
          var aiPre = document.createElement("div");
          aiPre.className = "group-context-ai";
          aiPre.textContent = grp.ai_instruction;
          main.appendChild(aiPre);
        }

        var editBtn = document.createElement("button");
        editBtn.type = "button";
        editBtn.className = "btn btn-sm";
        editBtn.textContent = hasContext ? "Edit Group" : "Add Group Context";
        editBtn.addEventListener("click", function () {
          openGroupModal("edit", grp);
        });

        banner.appendChild(main);
        banner.appendChild(editBtn);
      }

      function renderGroupSelect(selectedValue) {
        var sel = el("srv-group");
        if (!sel) return;
        var current = (typeof selectedValue === "string" ? selectedValue : sel.value || "").trim() || "General";
        sel.textContent = "";
        var seen = Object.create(null);
        var list = ["General"].concat(state.groups.map(function (g) { return g.name; }));
        if (current) list.push(current);
        list.forEach(function (rawName) {
          var name = (rawName || "").trim();
          if (!name || seen[name]) return;
          seen[name] = true;
          var opt = document.createElement("option");
          opt.value = name;
          opt.textContent = name;
          sel.appendChild(opt);
        });
        sel.value = current;
      }

      function getAuthStatusMeta(srv) {
        if (srv.auth_type === "bearer") {
          return {
            text: srv.has_auth ? "Bearer Active" : "Bearer Missing",
            chipCls: srv.has_auth ? "status-chip-ok" : "status-chip-warn"
          };
        }
        if (srv.auth_type === "oauth2") {
          if (srv.oauth_status === "connected") return { text: "OAuth Connected", chipCls: "status-chip-ok" };
          if (srv.oauth_status === "expired") return { text: "OAuth Expired", chipCls: "status-chip-danger" };
          return { text: "OAuth Pending", chipCls: "status-chip-warn" };
        }
        return { text: "No Auth", chipCls: "status-chip-muted" };
      }

      function getAuthStatusText(srv) {
        var meta = getAuthStatusMeta(srv);
        var legacyCls = "status-muted";
        if (meta.chipCls === "status-chip-ok") legacyCls = "status-ok";
        else if (meta.chipCls === "status-chip-warn") legacyCls = "status-warn";
        else if (meta.chipCls === "status-chip-danger") legacyCls = "status-danger";
        return { text: meta.text, cls: legacyCls, chipCls: meta.chipCls };
      }

      function renderServersList() {
        var container = el("servers-list");
        container.textContent = "";

        if (!state.servers.length) {
          var empty = document.createElement("div");
          empty.className = "empty-state";
          var iconWrap = document.createElement("div");
          iconWrap.className = "empty-icon-wrap";
          iconWrap.innerHTML = '<svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2" y="2" width="20" height="8" rx="2" ry="2"></rect><rect x="2" y="14" width="20" height="8" rx="2" ry="2"></rect><line x1="6" y1="6" x2="6.01" y2="6"></line><line x1="6" y1="18" x2="6.01" y2="18"></line></svg>';
          empty.appendChild(iconWrap);

          var title = document.createElement("h3");
          title.className = "empty-title";
          title.textContent = state.searchQuery || state.authFilter || state.selectedGroup
            ? "No matching MCP servers found"
            : "No MCP servers connected yet";
          var desc = document.createElement("p");
          desc.className = "empty-desc";
          desc.textContent = state.searchQuery || state.authFilter || state.selectedGroup
            ? "Try clearing your search query or switching active group and authentication filters."
            : "Connect your first remote MCP server with No Auth, Bearer Token, or OAuth 2.0 to begin routing agent requests.";
          empty.appendChild(title);
          empty.appendChild(desc);

          if (!state.searchQuery && !state.authFilter && !state.selectedGroup) {
            var addBtn = document.createElement("button");
            addBtn.type = "button";
            addBtn.className = "btn btn-primary";
            addBtn.textContent = "+ Connect First MCP Server";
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
          var aliasRow = document.createElement("div");
          aliasRow.className = "srv-alias-row";
          var aliasEl = document.createElement("div");
          aliasEl.className = "srv-alias";
          aliasEl.textContent = srv.alias;
          aliasRow.appendChild(aliasEl);
          if (srv.short_id) {
            var sidBtn = document.createElement("button");
            sidBtn.type = "button";
            sidBtn.className = "short-id-badge";
            sidBtn.textContent = srv.short_id;
            sidBtn.title = "Click to copy unique 5-char ID (" + srv.short_id + ")";
            sidBtn.setAttribute("aria-label", "Copy short ID " + srv.short_id + " for " + srv.alias);
            sidBtn.addEventListener("click", async function (ev) {
              ev.stopPropagation();
              var copied = await copyTextSafe(srv.short_id);
              if (copied) {
                sidBtn.classList.add("is-copied");
                setTimeout(function () { sidBtn.classList.remove("is-copied"); }, 1200);
                showToast("Copied ID " + srv.short_id + ".");
              } else {
                showToast("Could not copy ID.", true);
              }
            });
            aliasRow.appendChild(sidBtn);
          }
          if (srv.ai_instruction && srv.ai_instruction.trim()) {
            var aiTag = document.createElement("span");
            aiTag.className = "ai-badge";
            aiTag.textContent = "AI";
            aiTag.title = "AI instruction configured: " + srv.ai_instruction.slice(0, 120);
            aliasRow.appendChild(aiTag);
          }
          var urlEl = document.createElement("div");
          urlEl.className = "srv-url";
          urlEl.textContent = srv.url;
          colPrimary.appendChild(aliasRow);
          colPrimary.appendChild(urlEl);
          if (srv.description) {
            var descEl = document.createElement("div");
            descEl.className = "srv-desc";
            descEl.textContent = srv.description;
            colPrimary.appendChild(descEl);
          }

          var colGroup = document.createElement("div");
          colGroup.className = "srv-meta";
          var grpTag = document.createElement("span");
          grpTag.className = "group-tag";
          grpTag.textContent = srv.group_name || "General";
          colGroup.appendChild(grpTag);

          var colAuth = document.createElement("div");
          colAuth.className = "srv-meta";
          var authMeta = getAuthStatusText(srv);
          var chip = document.createElement("span");
          chip.className = "status-chip " + authMeta.chipCls;
          var dot = document.createElement("span");
          dot.className = "chip-dot";
          var label = document.createElement("span");
          label.className = "chip-text";
          label.textContent = authMeta.text;
          chip.appendChild(dot);
          chip.appendChild(label);
          colAuth.appendChild(chip);

          var colTransport = document.createElement("div");
          colTransport.className = "srv-meta tabular";
          var transBadge = document.createElement("span");
          transBadge.className = "transport-badge";
          var transType = document.createElement("span");
          transType.className = "transport-type";
          var typeMap = { "streamable-http": "HTTP", "sse": "SSE", "auto": "Auto" };
          transType.textContent = typeMap[srv.transport_type] || srv.transport_type;
          var sep = document.createElement("span");
          sep.className = "transport-sep";
          sep.textContent = "·";
          var toolCount = document.createElement("span");
          toolCount.className = "tool-count";
          toolCount.textContent = srv.tools.length + (srv.tools.length === 1 ? " tool" : " tools");
          transBadge.appendChild(transType);
          transBadge.appendChild(sep);
          transBadge.appendChild(toolCount);
          colTransport.appendChild(transBadge);

          var colActions = document.createElement("div");
          colActions.className = "row-actions";

          var testBtn = document.createElement("button");
          testBtn.type = "button";
          testBtn.className = "btn btn-sm";
          testBtn.textContent = "Test";
          testBtn.addEventListener("click", function () { handleTestServer(srv.alias, testBtn); });
          colActions.appendChild(testBtn);

          if (srv.auth_type === "oauth2") {
            var authBtn = document.createElement("button");
            authBtn.type = "button";
            authBtn.className = srv.oauth_status === "connected" ? "btn btn-sm" : "btn btn-sm btn-primary";
            authBtn.textContent = srv.oauth_status === "connected" ? "Re-Auth" : "Authorize";
            authBtn.addEventListener("click", function () { handleStartOAuth(srv.alias, authBtn); });
            colActions.appendChild(authBtn);
          }

          var toolsBtn = document.createElement("button");
          toolsBtn.type = "button";
          toolsBtn.className = "btn btn-sm";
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
          delBtn.className = "btn btn-ghost btn-sm btn-delete";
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
        state.editingShortId = (srv && srv.short_id) ? srv.short_id : null;
        setBanner("modal-error", "");

        var callbackUrl = (state.overview && state.overview.gateway && state.overview.gateway.oauthCallbackUrl) || (window.location.origin + "/api/oauth/callback");
        el("oauth-callback-display").value = callbackUrl;

        var sidPill = el("srv-short-id-pill");
        if (sidPill) {
          if (mode === "edit" && state.editingShortId) {
            sidPill.textContent = "ID: " + state.editingShortId;
            sidPill.setAttribute("aria-label", "Copy unique server ID " + state.editingShortId);
            sidPill.classList.remove("hidden");
          } else {
            sidPill.textContent = "";
            sidPill.classList.add("hidden");
          }
        }

        if (mode === "edit" && srv) {
          el("server-modal-title").textContent = "Edit MCP Server — " + srv.alias;
          el("srv-alias").value = srv.alias;
          var editGroup = srv.group_name || "General";
          renderGroupSelect(editGroup);
          el("srv-url").value = srv.url;
          el("srv-transport").value = srv.transport_type || "auto";
          el("srv-desc").value = srv.description || "";
          el("srv-ai-instruction").value = srv.ai_instruction || "";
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
          var initialGroup = state.selectedGroup || "General";
          renderGroupSelect(initialGroup);
          el("srv-url").value = "";
          el("srv-transport").value = "auto";
          el("srv-desc").value = "";
          el("srv-ai-instruction").value = "";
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

        updateCharCounter("srv-desc", "srv-desc-counter", 500);
        updateCharCounter("srv-ai-instruction", "srv-ai-counter", 2000);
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

      function openGroupModal(mode, grp) {
        state.groupModalMode = mode === "edit" ? "edit" : "create";
        state.editingGroupName = grp ? grp.name : null;
        setBanner("group-modal-error", "");

        var isEdit = state.groupModalMode === "edit" && grp;
        var isGeneral = isEdit && grp.name === "General";
        el("group-modal-title").textContent = isEdit ? ("Edit Group — " + grp.name) : "Add Group";
        el("grp-name").value = isEdit ? grp.name : "";
        el("grp-name").disabled = Boolean(isGeneral);
        el("grp-name-hint").classList.toggle("hidden", !isGeneral);
        el("grp-desc").value = isEdit ? (grp.description || "") : "";
        el("grp-ai-instruction").value = isEdit ? (grp.ai_instruction || "") : "";
        el("delete-group-btn").classList.toggle("hidden", !isEdit || Boolean(isGeneral));

        updateCharCounter("grp-desc", "grp-desc-counter", 500);
        updateCharCounter("grp-ai-instruction", "grp-ai-counter", 2000);
        el("group-modal-backdrop").classList.remove("hidden");
        if (isGeneral) {
          el("grp-desc").focus();
        } else {
          el("grp-name").focus();
        }
      }

      function closeGroupModal() {
        el("group-modal-backdrop").classList.add("hidden");
      }

      function openDeleteGroupModal(name) {
        state.deleteTargetGroup = name;
        el("delete-group-confirm-text").textContent =
          "Delete group '" + name + "'? Any MCP servers inside this group will be safely moved to 'General'.";
        el("delete-group-modal-backdrop").classList.remove("hidden");
      }

      function closeDeleteGroupModal() {
        state.deleteTargetGroup = null;
        el("delete-group-modal-backdrop").classList.add("hidden");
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
        el("drawer-subtitle").textContent =
          (srv.short_id ? ("ID: " + srv.short_id + " · ") : "") + srv.group_name + " · " + srv.transport_type;

        if (srv.ai_instruction && srv.ai_instruction.trim()) {
          var aiBox = document.createElement("div");
          aiBox.className = "drawer-ai-box";
          var aiLabel = document.createElement("div");
          aiLabel.className = "drawer-ai-label";
          aiLabel.textContent = "AI Instruction";
          var aiText = document.createElement("div");
          aiText.className = "drawer-ai-text";
          aiText.textContent = srv.ai_instruction;
          aiBox.appendChild(aiLabel);
          aiBox.appendChild(aiText);
          pane.appendChild(aiBox);
        }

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

          var head = document.createElement("div");
          head.className = "tool-head";

          var nameDiv = document.createElement("div");
          nameDiv.style.fontWeight = "700";
          nameDiv.className = "mono";
          nameDiv.textContent = tool.name;
          head.appendChild(nameDiv);

          var copyBtn = document.createElement("button");
          copyBtn.type = "button";
          copyBtn.className = "btn btn-sm";
          copyBtn.style.padding = "3px 8px";
          copyBtn.style.fontSize = "11.5px";
          copyBtn.innerHTML = COPY_ICON_SVG + " <span>Copy Schema</span>";
          copyBtn.title = "Copy tool JSON input schema";
          copyBtn.addEventListener("click", async function () {
            try {
              var schemaStr = JSON.stringify(tool.inputSchema || {}, null, 2);
              await navigator.clipboard.writeText(schemaStr);
              copyBtn.innerHTML = CHECK_ICON_SVG + " <span>Copied!</span>";
              copyBtn.classList.add("btn-copied");
              setTimeout(function () {
                copyBtn.innerHTML = COPY_ICON_SVG + " <span>Copy Schema</span>";
                copyBtn.classList.remove("btn-copied");
              }, 1800);
              showToast("Copied schema for " + tool.name);
            } catch (_) {
              showToast("Could not copy schema.", true);
            }
          });
          head.appendChild(copyBtn);
          item.appendChild(head);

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
            var isErr = entry.status === "error";
            status.className = "status-chip " + (isErr ? "status-chip-danger" : "status-chip-ok");
            status.style.flexShrink = "0";

            var dot = document.createElement("span");
            dot.className = "chip-dot";
            var text = document.createElement("span");
            text.className = "chip-text";
            text.textContent = entry.status + (entry.duration_ms != null ? " · " + entry.duration_ms + " ms" : "");
            status.appendChild(dot);
            status.appendChild(text);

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

          var head = document.createElement("div");
          head.className = "r2-head";

          var meta = document.createElement("div");
          meta.className = "field-hint tabular";
          meta.style.margin = "0";
          meta.textContent = chunk.key + " (" + chunk.offset + "–" + (chunk.offset + chunk.returnedLength) + " / " + chunk.totalLength + " chars)";
          head.appendChild(meta);

          var copyPayloadBtn = document.createElement("button");
          copyPayloadBtn.type = "button";
          copyPayloadBtn.className = "btn btn-sm";
          copyPayloadBtn.style.padding = "3px 8px";
          copyPayloadBtn.style.fontSize = "11.5px";
          copyPayloadBtn.innerHTML = COPY_ICON_SVG + " <span>Copy Payload</span>";
          copyPayloadBtn.title = "Copy offloaded payload content";
          copyPayloadBtn.addEventListener("click", async function () {
            try {
              await navigator.clipboard.writeText(chunk.content || "");
              copyPayloadBtn.innerHTML = CHECK_ICON_SVG + " <span>Copied!</span>";
              copyPayloadBtn.classList.add("btn-copied");
              setTimeout(function () {
                copyPayloadBtn.innerHTML = COPY_ICON_SVG + " <span>Copy Payload</span>";
                copyPayloadBtn.classList.remove("btn-copied");
              }, 1800);
              showToast("Copied R2 payload chunk.");
            } catch (_) {
              showToast("Could not copy payload.", true);
            }
          });
          head.appendChild(copyPayloadBtn);
          box.appendChild(head);

          var pre = document.createElement("pre");
          pre.className = "schema-pre";
          pre.textContent = chunk.content;
          box.appendChild(pre);

          if (chunk.hasMore && chunk.nextOffset !== null) {
            var nextBtn = document.createElement("button");
            nextBtn.type = "button";
            nextBtn.className = "btn btn-sm";
            nextBtn.style.marginTop = "8px";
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
      var copyTimer = null;
      el("copy-gateway-btn").addEventListener("click", async function () {
        var url = getCurrentGatewayUrl();
        if (!url) return;
        var btn = el("copy-gateway-btn");
        try {
          await navigator.clipboard.writeText(url);
          if (btn) {
            btn.innerHTML = CHECK_ICON_SVG + " <span>Copied!</span>";
            btn.classList.add("btn-copied");
            clearTimeout(copyTimer);
            copyTimer = setTimeout(function () {
              if (btn) {
                btn.innerHTML = COPY_ICON_SVG + " <span>Copy URL</span>";
                btn.classList.remove("btn-copied");
              }
            }, 1800);
          }
          showToast("Copied Master MCP URL.");
        } catch (_) {
          state.showSecretUrl = true;
          renderGatewayBar();
          showToast("Copy from the visible URL box.");
        }
      });
      var callbackCopyTimer = null;
      el("copy-callback-btn").addEventListener("click", async function () {
        var val = el("oauth-callback-display").value;
        if (!val) return;
        var btn = el("copy-callback-btn");
        try {
          await navigator.clipboard.writeText(val);
          if (btn) {
            btn.innerHTML = CHECK_ICON_SVG + " <span>Copied!</span>";
            btn.classList.add("btn-copied");
            clearTimeout(callbackCopyTimer);
            callbackCopyTimer = setTimeout(function () {
              if (btn) {
                btn.innerHTML = COPY_ICON_SVG + " <span>Copy</span>";
                btn.classList.remove("btn-copied");
              }
            }, 1800);
          }
          showToast("Copied OAuth callback URL.");
        } catch (_) {
          showToast("Could not copy callback URL.", true);
        }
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
      el("srv-short-id-pill").addEventListener("click", async function () {
        if (!state.editingShortId) return;
        var ok = await copyTextSafe(state.editingShortId);
        showToast(ok ? ("Copied ID " + state.editingShortId + ".") : "Could not copy ID.", !ok);
      });

      el("srv-desc").addEventListener("input", function () { updateCharCounter("srv-desc", "srv-desc-counter", 500); });
      el("srv-ai-instruction").addEventListener("input", function () { updateCharCounter("srv-ai-instruction", "srv-ai-counter", 2000); });
      el("grp-desc").addEventListener("input", function () { updateCharCounter("grp-desc", "grp-desc-counter", 500); });
      el("grp-ai-instruction").addEventListener("input", function () { updateCharCounter("grp-ai-instruction", "grp-ai-counter", 2000); });
      el("master-instruction-input").addEventListener("input", function () { updateCharCounter("master-instruction-input", "master-instruction-counter", 10000); });

      el("add-group-btn").addEventListener("click", function () { openGroupModal("create"); });
      el("mobile-add-group-btn").addEventListener("click", function () { openGroupModal("create"); });
      el("close-group-modal").addEventListener("click", closeGroupModal);
      el("cancel-group-modal").addEventListener("click", closeGroupModal);
      el("delete-group-btn").addEventListener("click", function () {
        if (!state.editingGroupName || state.editingGroupName === "General") return;
        var name = state.editingGroupName;
        closeGroupModal();
        openDeleteGroupModal(name);
      });

      el("nav-instructions-btn").addEventListener("click", function () {
        switchWorkspaceView("instructions");
      });
      el("mobile-instructions-btn").addEventListener("click", function () {
        switchWorkspaceView("instructions");
      });
      el("instructions-back-btn").addEventListener("click", function () {
        switchWorkspaceView("servers");
      });
      el("reload-instructions-btn").addEventListener("click", function () {
        void loadMasterInstructions(true);
      });
      el("save-instructions-btn").addEventListener("click", function () {
        void saveMasterInstructions();
      });

      el("group-form").addEventListener("submit", async function (e) {
        e.preventDefault();
        setBanner("group-modal-error", "");
        var saveBtn = el("save-group-btn");
        saveBtn.disabled = true;

        var nameVal = el("grp-name").value.trim();
        var descVal = el("grp-desc").value.trim();
        var aiVal = el("grp-ai-instruction").value.trim();

        try {
          if (state.groupModalMode === "create") {
            if (!nameVal) throw new Error("Group name is required.");
            await apiFetch("/api/admin/groups", {
              method: "POST",
              body: JSON.stringify({
                name: nameVal,
                description: descVal,
                aiInstruction: aiVal
              })
            });
            closeGroupModal();
            await loadDashboard();
            showToast("Created group '" + nameVal + "'.");
          } else {
            var target = state.editingGroupName;
            if (!target) throw new Error("Missing group name.");
            var body = {
              description: descVal,
              aiInstruction: aiVal
            };
            if (target !== "General" && nameVal && nameVal !== target) {
              body.newName = nameVal;
            }
            await apiFetch("/api/admin/groups/" + encodeURIComponent(target), {
              method: "PATCH",
              body: JSON.stringify(body)
            });
            if (state.selectedGroup === target && body.newName) {
              state.selectedGroup = body.newName;
            }
            closeGroupModal();
            await loadDashboard();
            showToast("Updated group '" + (body.newName || target) + "'.");
          }
        } catch (err) {
          setBanner("group-modal-error", err.message);
        } finally {
          saveBtn.disabled = false;
        }
      });

      el("cancel-delete-group-btn").addEventListener("click", closeDeleteGroupModal);
      el("confirm-delete-group-btn").addEventListener("click", async function () {
        if (!state.deleteTargetGroup) return;
        var target = state.deleteTargetGroup;
        el("confirm-delete-group-btn").disabled = true;
        try {
          var res = await apiFetch("/api/admin/groups/" + encodeURIComponent(target), { method: "DELETE" });
          if (state.selectedGroup === target) {
            state.selectedGroup = "";
          }
          closeDeleteGroupModal();
          await loadDashboard();
          var moved = res && typeof res.reassignedCount === "number" ? res.reassignedCount : 0;
          showToast(moved > 0
            ? ("Deleted group '" + target + "' (" + moved + " moved to General).")
            : ("Deleted group '" + target + "'."));
        } catch (err) {
          closeDeleteGroupModal();
          showToast(err.message, true);
        } finally {
          el("confirm-delete-group-btn").disabled = false;
        }
      });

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
        var aiInstrVal = el("srv-ai-instruction").value.trim();
        var testConn = el("srv-test-conn").checked;

        try {
          var payload = {
            group: groupVal,
            url: urlVal,
            transport: transportVal,
            description: descVal,
            aiInstruction: aiInstrVal,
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
      el("group-modal-backdrop").addEventListener("click", function (ev) {
        if (ev.target === el("group-modal-backdrop")) closeGroupModal();
      });
      el("delete-group-modal-backdrop").addEventListener("click", function (ev) {
        if (ev.target === el("delete-group-modal-backdrop")) closeDeleteGroupModal();
      });
      el("drawer-backdrop").addEventListener("click", function (ev) {
        if (ev.target === el("drawer-backdrop")) closeInspectorDrawer();
      });
      document.addEventListener("keydown", function (ev) {
        if (ev.key === "Escape" || ev.key === "Esc") {
          var serverOpen = !el("server-modal-backdrop").classList.contains("hidden");
          var deleteOpen = !el("delete-modal-backdrop").classList.contains("hidden");
          var groupOpen = !el("group-modal-backdrop").classList.contains("hidden");
          var deleteGroupOpen = !el("delete-group-modal-backdrop").classList.contains("hidden");
          var drawerOpen = !el("drawer-backdrop").classList.contains("hidden");
          if (serverOpen || deleteOpen || groupOpen || deleteGroupOpen || drawerOpen) {
            ev.preventDefault();
            closeServerModal();
            closeDeleteModal();
            closeGroupModal();
            closeDeleteGroupModal();
            closeInspectorDrawer();
          }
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

      ["theme-toggle-btn", "sidebar-theme-toggle-btn", "auth-theme-toggle-btn"].forEach(function (id) {
        var btn = el(id);
        if (btn) btn.addEventListener("click", toggleTheme);
      });

      try {
        var mq = window.matchMedia("(prefers-color-scheme: dark)");
        if (mq && mq.addEventListener) {
          mq.addEventListener("change", function () {
            if (!getStoredTheme()) {
              applyTheme(getEffectiveTheme());
            }
          });
        }
      } catch (_) {}

      bootstrap();
    })();
  </script>
</body>
</html>`;
}
