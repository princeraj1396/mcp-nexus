# Web Control Panel (`/admin`), Groups & Multi-Auth OAuth 2.0

The `mcp-nexus` Control Panel lets you personally organize MCP servers by group, configure **No Auth**, **Bearer / Header**, or **OAuth 2.0** connections in a compact web UI, test live tool discovery, and inspect execution logs and offloaded R2 outputs—all synced automatically with your AI agent's D1 state.

---

## 1. Accessing & Securing `/admin`

- **Browser Redirect:** Opening `/` in a browser (`Accept: text/html`) automatically redirects `302` to `/admin`. Non-HTML API/scanner requests to `/` still receive `404 {"error":"Not found"}`.
- **Authentication Modes:**
  1. **Configured Password (`ADMIN_PASSWORD` env secret):** Sign in at `/admin` using `ADMIN_USERNAME` (default `admin`) and `ADMIN_PASSWORD`.
  2. **First-Run Setup (`ALLOW_ADMIN_SETUP=true` in Node dev mode when `ADMIN_PASSWORD` is unset):** `/admin` opens a one-time **Create Admin Account** form (`POST /api/admin/setup`) requiring a password of at least 8 characters. Once claimed, subsequent setup calls return `409`.
  3. **Production Unconfigured:** If `ADMIN_PASSWORD` is missing and `ALLOW_ADMIN_SETUP` is not `"true"`, `/admin` shows an unconfigured notice and blocks login (`500`).
- **Session & Request Protections:**
  - Verified logins receive an HMAC-SHA256 signed `HttpOnly` cookie (`mcp_nexus_admin`, 12-hour TTL; `SameSite=Lax` on HTTP localhost, `Secure; SameSite=None; Partitioned` over HTTPS).
  - Brute-force protection locks login attempts after **10 failed tries within 5 minutes** per client IP (`429` + `Retry-After`).
  - Mutating requests (`POST`, `PATCH`, `DELETE`) enforce same-origin `Origin` / `Referer` validation (`403` on cross-origin mismatch).

---

## 2. Managing Groups & Master Gateway URLs

- **Master Gateway URL Bar:** Switch between **Streamable HTTP** (`/:secret/mcp`) and **SSE** (`/:secret/sse`), keep your secret slug masked by default, reveal it via **Show URL**, or copy it cleanly with **Copy URL** to paste into Claude, Cursor, Windsurf, or Cline.
- **Groups Sidebar & Mobile Strip:** Assign any server a group name (`General` by default, up to 40 chars). Click a group in the sidebar (or mobile tab bar) to filter the table, or combine with search (`alias`, `group`, `description`, `url`, tool names) and auth-mode tabs (`All`, `No Auth`, `Bearer`, `OAuth 2.0`).

---

## 3. Adding Servers Across All 3 Auth Modes

Click **+ Add MCP** and choose one of three authentication tabs:

1. **No Auth (`none`):** For open/public remote MCP endpoints. Optionally check **Test connection & sync tools on save** to probe transport and cache tools immediately.
2. **Bearer / Header (`bearer`):** Enter your `Authorization` header (for example `Bearer sk-...` or `Basic ...`). The credential is encrypted with AES-256-GCM before saving; when editing later, leaving the field blank keeps the existing encrypted credential intact.
3. **OAuth 2.0 (`oauth2`):**
   - **Authorization Code (PKCE S256):** Provide `Authorization URL`, `Token URL`, `Client ID`, optional `Client Secret`, and optional space-separated `Scopes`. Register the copyable callback URL shown in the modal (`https://<your-gateway-host>/api/oauth/callback`) in your OAuth provider app. Click **Save Server** and then **Authorize** (or leave **Launch OAuth authorization after saving** checked) to sign in at the provider; tokens are encrypted at rest and automatically sync back to the dashboard.
   - **Client Credentials (M2M):** Provide `Token URL`, `Client ID`, `Client Secret`, and optional `Scopes`. `mcp-nexus` exchanges credentials directly (`POST` form-encoded) and syncs tools automatically.

---

## 4. Tools, Execution Logs & R2 Output Inspector

- Click **Tools** on any server row to view its cached MCP tool names, descriptions, and JSON `inputSchema`.
- Click **Activity & R2 Logs** (or **Logs** on mobile) to review recent `call_tool` runs, subtle `[agent: <name>]` caller badges (when AI agents connect with `?agent=` or `x-mcp-agent`), latency (`ms`), sanitized error messages, and **Inspect R2 Output** buttons that paginate `> 15,000`-char payloads in `4,000`-character chunks directly inside the drawer. You can also query `GET /api/admin/logs?agent=<name>` programmatically.
