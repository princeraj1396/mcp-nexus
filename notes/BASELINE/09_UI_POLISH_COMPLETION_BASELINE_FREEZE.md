# BASELINE-09 — UI Polish Completion Active Baseline Freeze (`mcp-nexus`)

- **Baseline ID:** `BASELINE-09`
- **Freeze Timestamp:** `2026-12-18`
- **Status:** *(Superseded by `BASELINE-10` — `notes/BASELINE/10_AI_IDENTITY_PRE_UPGRADE_BASELINE_FREEZE.md`)*
- **Included Checkpoints:** `BASELINE-00` through `BASELINE-08` + Complete `UIP-Phase-01` through `UIP-Phase-05` (Dual-Theme Design System, Redesigned Gateway Hub, KPI Metric Cards, Server Data Grid & Badges, Modal & Drawer Ergonomics, Mobile Touch Targets & Accessibility)

---

## 1. Exact Verified Runtime & Repository Snapshot At Freeze

1. **Backend & Protocol Layer (`src/index.ts`, `src/server.ts`, `functions/[[path]].ts`, `src/proxy/*`, `src/storage/*`):**
   - Stateless Master MCP Protocol Gateway (`/:secret/mcp`, `/:secret/sse`) with constant-time `SECRET_SLUG` protection.
   - Dual-transport resolution (`StreamableHTTPClientTransport` with `SSEClientTransport` fallback; skips SSE on `401`/`429`).
   - Single-flight OAuth 2.0 token refresh coalescing (`inFlightOAuthRefreshes`), D1 token rotation race recovery, and automatic 1-time `forceRefresh` retry on `401 Unauthorized`.
   - Idempotent tool discovery transient retry (`discoverRemoteMcp`) on `502`/`503`/`504` vs. zero duplicate retries on mutating `executeRemoteTool`.
   - SSRF protection capping redirects at 3 hops and blocking private/loopback/CGNAT addresses.
   - Opt-in per-agent execution context (`?agent=`, `?readonly=true`, `?groups=`) with transparent backward compatibility.
   - Additive `agent_name` column in `execution_logs` with safe un-migrated D1 fallback.
   - R2 oversized payload offloading (`>15,000` chars) with pagination up to `10 MiB`.
   - Node.js local dev/prod parity in `server.ts` with optional atomic JSON snapshot persistence (`MCP_NEXUS_DATA_FILE`).

2. **Web Control Panel & REST API (`src/admin/*`):**
   - Session authentication via HMAC-SHA256 signed `HttpOnly` cookies (`mcp_nexus_admin`).
   - Durable admin account setup in D1 `admin_config` with PBKDF2-SHA256 password hashing and brute-force rate limiter (10 attempts / 5 mins).
   - Control API: `/api/admin/overview`, `/api/admin/servers`, `/api/admin/servers/:alias`, `/api/admin/servers/:alias/test`, `/api/admin/servers/:alias/oauth/start`, `/api/admin/logs?agent=`, `/api/admin/r2`.
   - PKCE OAuth callback handler: `GET /api/oauth/callback`.
   - Self-contained UI shell in `src/admin/ui.ts` adhering strictly to `ADMIN_PANEL_CSP` (`default-src 'self'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; base-uri 'none'; form-action 'self'`).

3. **Polished Enterprise UI Implementation Baseline (`src/admin/ui.ts`):**
   - **Dual-Theme Engine:** Complete Dark and Light design system tokens (`:root`, `[data-theme="dark"]`, `prefers-color-scheme`) with Sun/Moon toggle buttons in topbar, sidebar, and login screens.
   - **Master Gateway Connection Hub:** Real-time health indicator dot (`Ready`), secret slug mask/unmask, 1-click copy with 1.8-second animated checkmark feedback ("Copied!"), and client compatibility pills (`Claude Desktop`, `Cursor`, `Windsurf`, `Cline`, `Continue`).
   - **Elevated KPI Metric Cards:** 4-card metric strip displaying Connected Servers, Configured Groups, Cached Tool Schemas, and Encrypted OAuth Security badge.
   - **Server Data Grid & Semantic Chips:** Rebalanced 5-column layout with semantic status chips (`Bearer Active/Missing`, `OAuth Connected/Pending/Expired`, `No Auth` with 6px colored indicator dots), monospace transport badges, and structured action hierarchy with quiet delete button.
   - **Modal Ergonomics:** Hardware-accelerated modal entrance animations (`modal-in`), dashed section headers (`General Configuration`, `Remote Endpoint & Transport`, `Authentication & Security`), and animated copy checkmark on redirect callback URL.
   - **Enterprise Slide-Over Drawer:** Hardware-accelerated slide-in animation (`drawer-in`), frosted backdrop blur (`4px`), formatted JSON schema viewer with 1-click **"Copy Schema"** action, and paginated R2 payload inspector with **"Copy Payload"** action.
   - **Mobile Touch Ergonomics & Accessibility:** Touch targets $\ge 42-44\text{px}$ across all mobile buttons and form controls, full-width drawer and stacked layouts on $\le 640\text{px}$, high-contrast `:focus-visible` outline rings (`2px solid var(--accent)` + glow), and global `Escape` / `Esc` overlay dismissal.

---

## 2. Verification Proofs At Freeze

- **Vitest Automated Suite (`npm test`):** **9 / 9 suites, 78 / 78 tests PASSED** (0 failures, 100% pass rate)
  - `tests/crypto.test.ts` (5 tests)
  - `tests/d1.test.ts` (6 tests)
  - `tests/r2.test.ts` (4 tests)
  - `tests/transport.test.ts` (30 tests)
  - `tests/index.test.ts` (7 tests)
  - `tests/server.test.ts` (6 tests)
  - `tests/oauth.test.ts` (6 tests)
  - `tests/admin.test.ts` (3 tests)
  - `tests/cf-pages.test.ts` (11 tests)
- **Zero Node Built-in Imports in `src/` or `functions/`:** PASS (`ZERO_NODE_BUILTINS_OK`)
- **Cloudflare Pages Output Build (`npm run build:pages`):** PASS (Clean build at `dist/`)
- **Strict TypeScript Check (`compile_applet` & `lint_applet` / `tsc --noEmit`):** PASS (0 errors)
- **Directory Manifest Verification:** Every directory in `notes/`, `project/`, and `docs/` contains up-to-date `README.md` and `MANIFEST.md` files.
