# mcp-nexus Architecture Blueprint

`mcp-nexus` combines a **personal Web Control Panel (`/admin`)** and **authenticated REST Control API (`/api/admin/*`, `/api/oauth/callback`)** with a **secret-protected Master MCP Protocol Gateway (`/:secret/mcp`, `/:secret/sse`)** in one Web-Standard Hono Worker (`src/index.ts`), portable across **Cloudflare Workers**, **Cloudflare Pages (`functions/[[path]].ts`)**, and **Node.js (`server.ts`)**.

---

## 1. System Overview

```text
+-----------------------------------+   +--------------------------------------+
|       Admin Browser (/admin)      |   |         AI Agent / MCP Client        |
| (Desktop & Mobile Control Panel)  |   | (Claude, Cursor, Windsurf, Cline...) |
+-----------------+-----------------+   +------------------+-------------------+
                  | Signed HttpOnly Cookie                 | HTTPS: /:secret/mcp
                  | /admin, /api/admin/*,                  |        /:secret/sse
                  | /api/oauth/callback                    |
                  v                                        v
+-----------------------------------------------------------------------------+
|                        mcp-nexus Hono Gateway (src/index.ts)                |
|  - GET / -> 302 /admin (browser HTML) or 404 JSON (API callers)             |
|  - src/admin/auth.ts (HMAC Cookie, PBKDF2 Setup, Rate Limit, Origin CSRF)   |
|  - src/admin/routes.ts (REST Control API + PKCE OAuth Callback)             |
|  - src/admin/ui.ts (CSP-locked Self-Contained Control Panel UI)             |
| `/:secret/*` Guard -> `src/server.ts` (`McpAgentContext` + 6 Meta-Tools + Zod) |

---

## 2. Master Meta-Tools & Opt-In Multi-Agent Scoping (`src/index.ts`, `src/server.ts`)

Incoming MCP requests to `/:secret/mcp` or `/:secret/sse` optionally accept per-agent query parameters (`?agent=`, `?readonly=true|1|yes`, `?groups=Work,DevTools`) or headers (`x-mcp-agent`, `x-mcp-readonly`, `x-mcp-groups`). Connections without these parameters retain full unrestricted behavior.

1. **`connect_mcp(alias, url, authHeader?, transport?, clearAuth?, group?, description?, authType?)`** — Registers/updates a remote server, auto-detects Streamable HTTP / SSE (with 1-time transient `502`/`503`/`504` retry on idempotent discovery), encrypts credentials, caches tool schemas, assigns group & description, and preserves stored Bearer/OAuth credentials on reconnect unless `clearAuth: true`. *(Blocked cleanly when `?readonly=true`.)*
2. **`edit_mcp(alias, newAlias?, group?, description?, url?, transport?, authHeader?, clearAuth?, refreshTools?)`** — Renames aliases safely, moves between groups, edits descriptions/URLs/transport, updates or clears Bearer auth, and optionally re-probes tools. *(Blocked cleanly when `?readonly=true`.)*
3. **`list_mcps(alias?, includeSchemas?, group?)`** — Lists registered servers with optional single-alias or group filtering (scoped automatically when `?groups=` is active), compact mode (`includeSchemas: false`), `Group`, `Auth Mode` (`oauth2 (connected|pending|expired)` / `bearer` / `none`), and zero secret leakage.
4. **`call_tool(alias, toolName, args?)`** — Enforces `?groups=` scope if present, resolves auth via single-flight `resolveServerAuthHeader(...)` (coalescing concurrent OAuth 2.0 refreshes + automatic 1-time `401` forced refresh retry), executes the remote tool, logs telemetry (`alias`, `agent_name`, `duration_ms`, `r2_output_key`) in `execution_logs`, offloads payloads `> 15,000` chars to R2, and scrubs all secrets.
5. **`disconnect_mcp(alias)`** — Deletes a server row and its encrypted credentials/OAuth config/tokens from D1. *(Blocked cleanly when `?readonly=true`.)*
6. **`read_r2_output(key, offset?, limit?)`** — Paginates offloaded R2 outputs safely (`MAX_R2_READ_BYTES = 10 MiB`).

---

## 3. D1 Database Schema (`schema.sql` & `src/storage/d1.ts`)

### Table: `mcp_servers`
| Column | Type | Constraints | Description |
| --- | --- | --- | --- |
| `id` | `INTEGER` | `PRIMARY KEY AUTOINCREMENT` | Row ID |
| `alias` | `TEXT` | `UNIQUE NOT NULL` | Unique server slug |
| `group_name` | `TEXT` | `NOT NULL DEFAULT 'General'` | Group label (`idx_mcp_servers_group`) |
| `description` | `TEXT` | `NOT NULL DEFAULT ''` | Optional server summary |
| `url` | `TEXT` | `NOT NULL` | Remote MCP endpoint URL |
| `transport_type` | `TEXT` | `NOT NULL DEFAULT 'auto'` | `'auto'`, `'streamable-http'`, or `'sse'` |
| `auth_type` | `TEXT` | `NOT NULL DEFAULT 'none'` | `'none'`, `'bearer'`, or `'oauth2'` |
| `encrypted_auth` | `TEXT` | `NULL` | AES-256-GCM `<iv>:<ciphertext>` for Bearer/Header |
| `encrypted_oauth_config` | `TEXT` | `NULL` | AES-256-GCM encrypted `OAuth2Config` JSON |
| `encrypted_oauth_tokens` | `TEXT` | `NULL` | AES-256-GCM encrypted `OAuth2TokenBundle` JSON |
| `oauth_expires_at` | `TEXT` | `NULL` | ISO expiry timestamp of active access token |
| `tools_cache` | `TEXT` | `NOT NULL DEFAULT '[]'` | JSON array of cached tool schemas |
| `status` | `TEXT` | `NOT NULL DEFAULT 'active'` | `'active'` |
| `created_at` / `updated_at` | `TEXT` | `NOT NULL` | SQLite UTC timestamps |

### Table: `oauth_states`
| Column | Type | Constraints | Description |
| --- | --- | --- | --- |
| `state` | `TEXT` | `PRIMARY KEY` | Cryptographic PKCE `state` token |
| `alias` | `TEXT` | `NOT NULL` | Target MCP server alias |
| `code_verifier` | `TEXT` | `NOT NULL` | PKCE `code_verifier` (`S256`) |
| `redirect_uri` | `TEXT` | `NOT NULL` | Validated callback URL |
| `expires_at` | `TEXT` | `NOT NULL` | 10-minute expiration ISO timestamp (`idx_oauth_states_expires_at`) |
| `created_at` | `TEXT` | `NOT NULL` | SQLite UTC creation timestamp |

### Table: `execution_logs`
| Column | Type | Constraints | Description |
| --- | --- | --- | --- |
| `id` | `INTEGER` | `PRIMARY KEY AUTOINCREMENT` | Log entry ID |
| `alias` | `TEXT` | `NOT NULL` | Target server alias |
| `agent_name` | `TEXT` | `NOT NULL DEFAULT ''` | Optional agent label from `?agent=` or `x-mcp-agent` (`idx_execution_logs_agent_name` created by `cf-auto-setup.mjs`) |
| `tool_name` | `TEXT` | `NOT NULL` | Executed remote tool name |
| `status` | `TEXT` | `NOT NULL` | `'success'` or `'error'` |
| `duration_ms` | `INTEGER` | `NULL` | Execution duration in milliseconds |
| `r2_output_key` | `TEXT` | `NULL` | R2 key if output exceeded 15,000 chars |
| `error_message` | `TEXT` | `NULL` | Secret-redacted error string |
| `created_at` | `TEXT` | `NOT NULL` | SQLite UTC timestamp |

### Table: `admin_config`
| Column | Type | Constraints | Description |
| --- | --- | --- | --- |
| `id` | `INTEGER` | `PRIMARY KEY CHECK (id = 1)` | Singleton row ID (`1`) |
| `username` | `TEXT` | `NOT NULL` | Bootstrapped `/admin` username |
| `password_hash` | `TEXT` | `NOT NULL` | PBKDF2-SHA256 salted password hash (`pbkdf2$...`) |
| `created_at` / `updated_at` | `TEXT` | `NOT NULL` | SQLite UTC timestamps |

---

## 4. Web Control Panel Architecture (`src/admin/ui.ts`)

The Web Control Panel (`/admin`) is delivered as a zero-dependency, self-contained single-page application embedded directly in the Worker with strict Content Security Policy (`ADMIN_PANEL_CSP`):
- **Design System:** Dual-theme engine supporting Light and Dark modes with automatic `prefers-color-scheme` synchronization, unified 8-step spacing scale, and pure inline SVG iconography.
- **Gateway Hub & KPI Metrics:** Real-time health indicator dot (`Ready`), secret slug mask/unmask, 1.8-second animated copy checkmark feedback, client compatibility pills, and 4 elevated KPI stat cards.
- **Server Data Grid:** 5-column responsive layout with semantic status chips (`.status-chip` with 6px colored indicator dots), monospace transport badges, and hierarchical row actions.
- **Slide-Over Drawer:** Hardware-accelerated sliding drawer (`220ms` cubic-bezier) with 4px backdrop frosted blur, 1-click **"Copy Schema"** action, pre-wrap monospace formatting, and paginated R2 payload inspector with **"Copy Payload"** action.
- **Ergonomics & Accessibility:** High-contrast focus rings (`:focus-visible`), global `Escape` dismissal for all modals/drawers, and mobile touch targets $\ge 42-44\text{px}$ across all viewports.
