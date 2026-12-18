# 02 — Features and Workflows

## End-to-End Bi-Directional Lifecycle (Control Panel + AI Agent)

1. **Single Gateway Connection for AI Clients:**
   Connect any MCP client once to `https://<host>/<SECRET_SLUG>/mcp` (or `/sse`).
2. **Personal Admin Management (`/admin`):**
   - Browser requests to `/` (`Accept: text/html`) redirect `302` → `/admin` (API callers receive `404`).
   - Sign in with `ADMIN_PASSWORD` (or create your account via first-run Setup when `ALLOW_ADMIN_SETUP=true`).
   - Organize servers into groups (`Work`, `DevTools`, `General`, etc.), connect **No Auth**, **Bearer / Header**, or **OAuth 2.0** (`Authorization Code PKCE S256` & `Client Credentials`), inspect cached tool schemas, view execution logs, and inspect offloaded R2 payloads.
3. **Autonomous AI Agent Orchestration (`src/server.ts`):**
   In any chat session, the AI agent receives the configured **Master Gateway Entry Instruction** via MCP `initialize.instructions` (and inside `list_mcps`), sees 6 Master Meta-Tools, and shares the exact same D1 database (`mcp_servers`, `mcp_groups`, `gateway_settings`, `execution_logs`) and R2 bucket (`STORAGE`) as `/admin`.

---

## Complete Feature Breakdown

### The 6 Master Meta-Tools (`src/server.ts`)

1. **`connect_mcp(alias, url, authHeader?, transport?, clearAuth?, group?, description?, authType?, aiInstruction?)`**
   - Registers or updates a remote MCP server, assigns an unambiguous 5-character uppercase `short_id` (via Web Crypto `generateShortId(5)` with collision checks), auto-detects Streamable HTTP / SSE transport, caches `tools/list`, encrypts Bearer headers with AES-256-GCM, and sets `group` (default `"General"`), `description`, `aiInstruction` (`<= 2,000` chars), and `authType` (`"none" | "bearer" | "oauth2"`).
   - Preserves existing Bearer/OAuth 2.0 credentials and `short_id` on reconnect unless `clearAuth: true`.
2. **`edit_mcp(alias, newAlias?, group?, description?, aiInstruction?, url?, transport?, authHeader?, clearAuth?, refreshTools?)`**
   - Targets a server by `alias` **or** case-insensitive 5-char `short_id`. Updates metadata (group, description, AI instruction), renames `alias` safely (`UNIQUE` collision checked), updates SSRF-checked URL/transport, rotates/clears Bearer auth, and optionally re-probes tools (`refreshTools: true`).
3. **`list_mcps(alias?, includeSchemas?, group?)`**
   - Lists connected servers filtered by `alias` (or `short_id`) and/or `group`. Prepends `[Master Gateway Instruction]` (when configured) and scope-isolated `[Group Identity & Instructions]` headers, exposing each server's `[ID: <short_id>]`, `Group`, `Description`, `AI Instruction`, `Auth Mode` (`oauth2 (connected|pending|expired)` / `bearer` / `none`), transport, and cached tool definitions (compact mode with `includeSchemas: false`). Never returns encrypted credentials.
4. **`call_tool(alias, toolName, args?)`**
   - Resolves the server by `alias` **or** case-insensitive 5-char `short_id`, logging the canonical `alias` to `execution_logs`.
   - Resolves outbound credentials via `resolveServerAuthHeader(...)` (`none`, decrypted `bearer`, or `oauth2` with automatic 60s pre-expiry refresh token rotation and D1 write-back).
   - Executes the remote tool, logs execution duration/status/R2 key/optional `agent_name` to `execution_logs`, offloads outputs `> 15,000` characters to R2, and scrubs all secrets (including OAuth tokens & client secrets) on errors.
5. **`disconnect_mcp(alias)`**
   - Resolves the server by `alias` **or** case-insensitive 5-char `short_id`, then removes the row, encrypted credentials/OAuth config/tokens, and cached tools from D1.
6. **`read_r2_output(key, offset?, limit?)`**
   - Paginates oversized tool outputs stored in `STORAGE` under `outputs/`.

---

### Web Control Panel & Multi-Auth Workflows (`/admin`, `/api/admin/*`, `/api/oauth/callback`)

- **Admin Auth & Sessions (`src/admin/auth.ts`):** Constant-time verification (`env.ADMIN_PASSWORD` priority #1, or PBKDF2-SHA256 bootstrapped account persisted in D1 `admin_config` across serverless cold starts), HMAC-SHA256 signed `HttpOnly` cookie, 5-min sliding-window brute-force limiter (`429`), and Origin/Referer CSRF check (`403`).
- **Control API (`src/admin/routes.ts`):** Overview stats (`hasMasterInstruction` + group metadata) + masked/toggleable Master URLs, filtered `GET /api/admin/servers` (`?group=`, `?authType=`, `?q=` matching `short_id` & `ai_instruction`), `POST`/`PATCH`/`DELETE`/`test`/`oauth/start` (supporting dual `alias` or `short_id` route params), Group Identity CRUD (`GET`/`POST /api/admin/groups`, `PATCH`/`DELETE /api/admin/groups/:name` with `General` lock, `409` rename conflict guard & safe reassignment to `General`), Master Entry Instructions (`GET`/`PUT /api/admin/instructions`, `<= 10,000` chars), `/api/oauth/callback` (one-time PKCE `state` verification + token exchange + tool sync), `GET /api/admin/logs`, and paginated `GET /api/admin/r2`.
- **Control Panel UI (`src/admin/ui.ts`):** Self-contained ultra-compact responsive dashboard protected by `ADMIN_PANEL_CSP` and XSS-safe DOM builders (`.textContent` only), featuring clickable 5-char `short_id` copy badges, `AI` indicator pills, full-width Server Description & AI Instruction fields with counters, `+ Add Group` / Edit Group modal + in-page delete confirmation + Group Context Banner, and the dedicated `AI Instructions` page with synced `Active`/`Empty` badges on desktop and mobile.
- **Zero-Manual Cloudflare Pages Auto-Setup (`functions/[[path]].ts` + `scripts/cf-auto-setup.mjs`):** When `CLOUDFLARE_API_TOKEN` + `CLOUDFLARE_ACCOUNT_ID` are set during `npm run build:pages`, D1 (`mcp-nexus-db`), `schema.sql`, R2 (`mcp-nexus-storage`), `DB`/`STORAGE` bindings, and missing secrets (`SECRET_SLUG`, `ENCRYPTION_KEY`, `ALLOW_ADMIN_SETUP`/`ADMIN_PASSWORD`) are created once on first build and safely reused/preserved across every subsequent rebuild.

---

### Smart Payload Offloading (`15,000`-Char Threshold)

Identical across AI chat (`call_tool` -> `read_r2_output`) and Web Control Panel (`Execution Logs` -> `Inspect R2 Output`): responses exceeding `15,000` characters are saved to R2 under `outputs/` with a `2,000`-character inline preview.
