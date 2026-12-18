# BASELINE-08 — UI Polish Pre-Upgrade Active Baseline Freeze (`mcp-nexus`)

- **Baseline ID:** `BASELINE-08`
- **Freeze Timestamp:** `2026-12-18`
- **Status:** **ACTIVE CANONICAL BASELINE (Supersedes `BASELINE-07`)**
- **Included Checkpoints:** `BASELINE-00` through `BASELINE-07` (Full Backend, Multi-Agent Concurrency, Single-Flight OAuth, 401/429/5xx Resilience, and Opt-In Agent Scoping)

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

3. **Current UI Implementation Baseline (`src/admin/ui.ts` lines 1–2123):**
   - Light mode only (`:root` color tokens: `--bg: #f8fafc`, `--surface: #ffffff`, `--border: #e2e8f0`).
   - Standard 2-column dashboard layout (`244px` sidebar + topbar + workspace).
   - Utility-styled Master Gateway connection strip (`.gateway-bar`).
   - Plain inline text KPI stats (`.summary-row`).
   - Grid-based server table (`.server-row`) with 5 adjacent text buttons in the actions column.
   - Slide-over inspector drawer for tool schemas and execution logs.
   - Add/Edit Server modal with segmented tabs for `none`, `bearer`, and `oauth2`.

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
- **Cloudflare Pages Output Build (`npm run build:pages`):** PASS
- **Wrangler Functions Build (`wrangler pages functions build`):** PASS (`wrangler@4.175.0`)
- **Strict TypeScript Check (`npm run typecheck` / `tsc --noEmit`):** PASS (0 errors)
- **Directory Manifest Verification:** Every directory in `notes/`, `project/`, and `docs/` contains valid `README.md` and `MANIFEST.md` files.
