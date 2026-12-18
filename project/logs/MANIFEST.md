# project/logs/ — Manifest

Index of all implementation and fix logs under `project/logs/`.

| Path | Type | Phase | Description |
| --- | --- | --- | --- |
| `README.md` | File | Setup | Purpose and update rules for `project/logs/` |
| `MANIFEST.md` | File | Setup | Inventory of all update/fix log files |
| `phase-03-config-schema-types.md` | File | Phase 3 | Phase 3 completion log for config, dependencies, schema, and `src/types.ts` |
| `phase-04-security-storage.md` | File | Phase 4 | Phase 4 completion log for `src/utils/crypto.ts`, `src/storage/d1.ts`, and `src/storage/r2.ts` |
| `phase-05-proxy-transport.md` | File | Phase 5 | Phase 5 completion log for `src/proxy/transport.ts` and `src/proxy/client.ts` |
| `phase-06-server-gateway.md` | File | Phase 6 | Phase 6 completion log for `src/server.ts` and `src/index.ts` |
| `audit-forensic-remediation.md` | File | Audit | Forensic audit remediation log for security, cleanup, and doc drift fixes |
| `prod-phase-01-secret-redaction-auth.md` | File | Prod Phase-01 | Secret redaction across errors/logs/R2 and safe credential preservation on `connect_mcp` reconnect |
| `prod-phase-02-proxy-ssrf-timeouts.md` | File | Prod Phase-02 | SSRF redirect guard, CGNAT/multicast IPv4 blocks, and bounded remote execution timeouts |
| `prod-phase-03-gateway-r2-hardening.md` | File | Prod Phase-03 | HTTP security headers, 1 MiB body-size cap, R2 customMetadata, and 10 MiB R2 read guard |
| `prod-phase-04-list-mcps-version.md` | File | Prod Phase-04 | Shared `APP_VERSION` constant and context-safe `list_mcps` filtering (`alias`, `includeSchemas`) |
| `prod-phase-05-tests-ci.md` | File | Prod Phase-05 | Automated Vitest suite (50 tests), `build:check` script, and Gitea Actions CI workflow |
| `prod-phase-06-docs-readiness.md` | File | Prod Phase-06 | Complete verified `docs/` user & operator guides (17 files) and final pre-deploy readiness |
| `cp-phase-01-schema-types-storage.md` | File | CP-Phase-01 | Schema, domain types, group/OAuth/logs D1 queries, and in-memory D1 stub updates |
| `cp-phase-02-admin-auth-session.md` | File | CP-Phase-02 | Admin login/setup/session endpoints, HMAC-SHA256 cookies, PBKDF2 hashing, rate limiter, and CSRF guard |
| `cp-phase-03-multi-auth-oauth.md` | File | CP-Phase-03 | Multi-auth proxy engine supporting No-Auth, Bearer, and OAuth 2.0 (PKCE S256, Client Credentials, Auto-Refresh) |
| `cp-phase-04-agent-meta-tools.md` | File | CP-Phase-04 | AI Agent full-parity meta-tools (`connect_mcp` groups/authType, new `edit_mcp`, `list_mcps` group filter, OAuth-aware `call_tool`) |
| `cp-phase-05-admin-rest-api.md` | File | CP-Phase-05 | Authenticated Admin REST Control API (`/api/admin/*`) and PKCE OAuth callback route (`/api/oauth/callback`) |
| `cp-phase-06-web-control-panel-ui.md` | File | CP-Phase-06 | Compact responsive `/admin` Control Panel UI (`src/admin/ui.ts`), `/admin` + browser `/` routes (`src/index.ts`), and Playwright UI polish |
| `cp-phase-07-tests-persistence-docs.md` | File | CP-Phase-07 | Optional atomic JSON persistence (`server.ts`), 61/61 Vitest regression coverage, synchronized `docs/` + `project/`, and `BASELINE-03` freeze |
| `cfp-phase-01-durable-d1-admin-auth.md` | File | CFP-Phase-01 | Singleton `admin_config` D1 persistence for stateless Cloudflare edge cold-start admin setup durability |
| `cfp-phase-02-pages-adapter-static.md` | File | CFP-Phase-02 | Hono v5 compatible `functions/[[path]].ts` Pages adapter and collision-free `dist/_routes.json` builder |
| `cfp-phase-03-cf-auto-setup.md` | File | CFP-Phase-03 | Idempotent Cloudflare API v4 D1/R2 provisioner, schema upgrader, and non-overwriting Pages secret sync (`scripts/cf-auto-setup.mjs`) |
| `cfp-phase-04-scripts-env-config.md` | File | CFP-Phase-04 | Non-breaking `package.json` Pages scripts (`cf:setup`, `build:pages`, `deploy:pages`) and `.env.example`/`.dev.vars.example` updates |
| `cfp-phase-05-tests-docs-freeze.md` | File | CFP-Phase-05 | Cloudflare Pages/auto-setup regression tests (`tests/cf-pages.test.ts`), complete docs/project sync, and `BASELINE-04` freeze |
| `pfr-phase-01-pages-deploy-autosetup.md` | File | PFR-Phase-01 | Fixed `deploy:pages` (`scripts/cf-deploy-pages.mjs`, `wrangler` devDep) and `cf-auto-setup.mjs` (preview URL inference, D1 pagination, `nodejs_compat`, `ENCRYPTION_KEY` divergence guard) |
| `pfr-phase-02-runtime-guards-snapshot.md` | File | PFR-Phase-02 | Unbound D1/R2 `503` / MCP `isError` safety guards (`src/admin/routes.ts`, `src/server.ts`) and `adminConfig` persistence parity in `server.ts` |
| `pfr-phase-03-tests-docs-baseline.md` | File | PFR-Phase-03 | Expanded `tests/cf-pages.test.ts` (`70/70` total suite), synced `docs/` + API contract notes, and `BASELINE-05` freeze |
| `pfr-patch-01-admin-redirect-bindings.md` | File | PFR-Patch-01 | Fixed `/admin/` trailing-slash redirect, Build #1 `bindingsPending` UI/session detection, and browser any-URL setup redirect while keeping API stealth |
| `mah-phase-01-oauth-concurrency.md` | File | MAH-Phase-01 | Single-flight OAuth 2.0 refresh coalescing, D1 rotation race recovery, and `401` forced refresh retry (`src/proxy/oauth.ts`, `src/proxy/client.ts`) |
| `mah-phase-02-transport-retry.md` | File | MAH-Phase-02 | Upstream `429 Retry-After` & `502`/`503`/`504` error classification + 1-time transient retry on idempotent `discoverRemoteMcp` (`src/proxy/transport.ts`, `src/proxy/client.ts`) |
| `mah-phase-03-agent-context-audit.md` | File | MAH-Phase-03 | Opt-in `?agent`/`?readonly`/`?groups` context, `execution_logs.agent_name` migration + D1 fallback, `call_tool` `401` retry wiring, and Logs UI badge |
| `mah-phase-04-tests-docs-freeze.md` | File | MAH-Phase-04 | Regression tests across 7 suites (78/78 tests pass), full docs sync, and BASELINE-07 freeze |
| `uip-phase-01-dual-theme.md` | File | UIP-Phase-01 | Dual-Theme design system, CSS tokens, theme switcher component, and branded SVG icons in `src/admin/ui.ts` |
| `uip-phase-02-gateway-kpi.md` | File | UIP-Phase-02 | Redesigned Master Gateway Connection Hub, animated copy feedback, and elevated KPI Metric Cards grid in `src/admin/ui.ts` |
| `uip-phase-03-grid-badges.md` | File | UIP-Phase-03 | Server Data Grid architecture, semantic status chips with colored indicator dots, group tags, transport badges, and action hierarchy in `src/admin/ui.ts` |
| `uip-phase-04-modals-drawer.md` | File | UIP-Phase-04 | Modal form ergonomics, section headers, slide-over drawer entrance animations, blur, schema preformatting & quick-copy actions in `src/admin/ui.ts` |
| `uip-phase-05-mobile-a11y-freeze.md` | File | UIP-Phase-05 | Mobile touch targets, keyboard focus-visible rings, ESC modal dismissal, docs sync, and BASELINE-09 freeze |
| `uip-compact-design.md` | File | UIP-Compact | Ultra-compact, small-size, clean and professional developer-grade UI refactoring in `src/admin/ui.ts` |
| `aiid-phase-01-schema-storage.md` | File | AIID-Phase-01 | Schema & storage upgrade for 5-char `short_id`, `ai_instruction`, `mcp_groups`, `gateway_settings`, D1 auto-migration, and Node mock parity |
| `aiid-phase-02-gateway-instructions.md` | File | AIID-Phase-02 | Master Gateway Entry Instructions (`initialize.instructions` + `list_mcps`), `alias`/`short_id` dual routing, and Group/Per-MCP AI instructions |
| `aiid-phase-03-admin-api.md` | File | AIID-Phase-03 | Admin REST Control API updates for `short_id`/`aiInstruction`, `/api/admin/groups*` Group Identity CRUD, and `/api/admin/instructions` |
| `aiid-phase-04-control-panel-ui.md` | File | AIID-Phase-04 | Ultra-compact Control Panel UI (`src/admin/ui.ts`) for `short_id` badges, AI instructions, `+ Add Group` modal, context banner, and Master AI Instructions page |
| `aiid-phase-05-tests-docs-freeze.md` | File | AIID-Phase-05 | End-to-end Vitest suite (`tests/ai-identity.test.ts`, 10/10 suites, 82/82 tests), `project/` + `docs/` sync, and `BASELINE-11` freeze |
| `aiid-patch-01-group-select.md` | File | AIID-Patch-01 | Converted Add/Edit MCP Server modal Group field (`#srv-group`) from `<input>` + `<datalist>` to a native `<select>` dropdown populated with added groups |
| `cf-autosetup-patch-01-index-order.md` | File | CF-Patch-01 | Fixed Cloudflare Pages rebuild D1 error (`7500: no such column: short_id`) by running `ALTER TABLE` migrations strictly before `CREATE [UNIQUE] INDEX` in `scripts/cf-auto-setup.mjs` |
| `branding-icons-setup.md` | File | Branding | Unified `mcp-nexus` squircle logo, public `/favicon.*`/`/apple-touch-icon.png`/`/icon-*.png`/`/manifest.webmanifest` routes, `/admin` head branding, and MCP `serverInfo.icons` |
