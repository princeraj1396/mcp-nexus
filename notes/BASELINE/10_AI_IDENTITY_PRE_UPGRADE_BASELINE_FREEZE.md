# BASELINE-10 — Pre-AI-Identity & Instructions Active Baseline Freeze (`mcp-nexus`)

- **Baseline ID:** `BASELINE-10`
- **Freeze Timestamp:** `2026-12-18`
- **Status:** **ACTIVE CANONICAL BASELINE (Supersedes `BASELINE-09`)**
- **Included Checkpoints:** `BASELINE-00` through `BASELINE-09` + `UIP-Compact` (Ultra-Compact Developer-Grade Control Panel UI & Auth-Topbar Overlap Fix)

---

## 1. Exact Verified Runtime & Repository Snapshot At Freeze

1. **Database Schema (`schema.sql`) & Provisioning (`scripts/cf-auto-setup.mjs`):**
   - **Tables (4):** `mcp_servers`, `execution_logs`, `oauth_states`, `admin_config`.
   - `mcp_servers` columns: `id`, `alias` (`UNIQUE`), `group_name`, `description`, `url`, `transport_type`, `auth_type`, `encrypted_auth`, `encrypted_oauth_config`, `encrypted_oauth_tokens`, `oauth_expires_at`, `tools_cache`, `status`, `created_at`, `updated_at`.
   - *Verified Absence (Pre-Upgrade State):* No `short_id` column, no `ai_instruction` column on `mcp_servers`, no `mcp_groups` table (groups derived solely via `GROUP BY group_name`), and no `gateway_settings` table.
   - `scripts/cf-auto-setup.mjs` auto-applies `schema.sql` statements and performs `PRAGMA table_info(...)` additive upgrades for `REQUIRED_MCP_SERVER_COLUMNS` and `REQUIRED_EXECUTION_LOG_COLUMNS`.

2. **Node.js Parity & Test Environment (`server.ts`):**
   - In-memory D1 (`createInMemoryD1`) and R2 (`createInMemoryR2`) parity layer with optional atomic JSON persistence (`MCP_NEXUS_DATA_FILE`) and `adminConfig` durability.
   - Serves via `@hono/node-server` on port `3000`.

3. **Gateway Protocol & MCP Meta-Tools (`src/index.ts`, `src/server.ts`, `src/proxy/*`, `src/storage/*`):**
   - `src/index.ts`: Constant-time `SECRET_SLUG` validation protecting `/:secret/mcp` and `/:secret/sse`; browser navigation redirect to `/admin` when setup pending; strict security headers (`X-Content-Type-Options`, `Referrer-Policy`, `Cache-Control: no-store`).
   - `src/server.ts`: Synchronous `createMasterMcpServer(env, context)` instantiates `new McpServer({ name: "mcp-nexus", version: APP_VERSION })` (currently without `instructions`) and registers 6 meta-tools:
     1. `connect_mcp`
     2. `edit_mcp`
     3. `list_mcps`
     4. `call_tool`
     5. `disconnect_mcp`
     6. `read_r2_output`
   - Single-flight OAuth 2.0 refresh coalescing (`inFlightOAuthRefreshes`), 401 retry, transient 502/503/504 discovery retry, SSRF URL + 3-hop redirect guard, AES-256-GCM encryption (`src/utils/crypto.ts`), R2 payload offload `>15,000` chars (`src/storage/r2.ts`).

4. **Admin REST API & Web Control Panel (`src/admin/routes.ts`, `src/admin/auth.ts`, `src/admin/ui.ts`):**
   - 10 authenticated Control API routes (`/api/admin/overview`, `/api/admin/servers`, `/api/admin/servers/:alias`, `/api/admin/servers/:alias/test`, `/api/admin/servers/:alias/oauth/start`, `/api/admin/logs`, `/api/admin/r2`, plus `/api/oauth/callback`) and 4 auth routes (`/api/admin/session`, `/api/admin/setup`, `/api/admin/login`, `/api/admin/logout`).
   - Ultra-compact Control Panel UI (`src/admin/ui.ts`, 3,030 lines) with 13px base font, 32px/26px controls, 210px sidebar, 46px topbar, dual-theme switcher, Gateway Hub, 4 KPI metric cards, semantic status chips, compact modal (`520px`), slide-over drawer (`500px`), and auth-topbar overlap dual-guard fix.

---

## 2. Live Verification Proofs At Freeze

- **Vitest Automated Suite (`npm test`):** **9 / 9 suites, 78 / 78 tests PASSED** (0 failures, 100% pass rate)
- **TypeScript Build (`npm run build` / `compile_applet`):** PASS (0 errors)
- **TypeScript Lint (`npm run lint` / `lint_applet` / `tsc --noEmit`):** PASS (0 errors)
- **Cloudflare Pages Build (`npm run build:pages`):** PASS (`dist/_routes.json` ready)
- **Cloudflare Worker Dry-Run (`npx wrangler deploy --dry-run`):** PASS (`1904.56 KiB` / gzip `334.72 KiB`, D1 & R2 bindings intact)
- **Cloudflare Pages Functions Compile (`wrangler pages functions build`):** PASS
