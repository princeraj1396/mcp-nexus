# 006 — Panel ↔ AI Agent Bi-Directional Sync & Security Architecture Contract

- **Baseline:** `BASELINE-02`
- **Purpose:** Keep Control Panel, Multi-Auth, and AI Agent development 100% consistent across all 7 phases without breaking any existing MCP protocol contracts.

---

## 1. Bi-Directional Sync Model (Single Source of Truth)

Both interfaces read and write the **exact same `env.DB` (`mcp_servers`, `execution_logs`, `oauth_states`) and `env.STORAGE` (`R2`)**:

```text
  +-----------------------------+         +----------------------------------+
  |   Personal Web Control      |         |   AI Client (Claude/Cursor/etc.) |
  |   Panel (/admin + /api)     |         |   via /:secret/mcp or /:secret/sse
  +--------------+--------------+         +----------------+-----------------+
                 |                                         |
                 |  Admin Cookie (HMAC-SHA256)             |  Constant-time SECRET_SLUG
                 v                                         v
         +-------+-----------------------------------------+-------+
         |               Shared Storage & Proxy Core               |
         |  - src/storage/d1.ts  (mcp_servers, logs, oauth_states) |
         |  - src/storage/r2.ts  (offloaded >15k char outputs)     |
         |  - src/utils/crypto.ts (AES-256-GCM + HMAC + redact)    |
         |  - src/proxy/oauth.ts & transport.ts & client.ts        |
         +---------------------------------------------------------+
```

- **Workflow A (Panel → AI Agent):** User logs into `/admin`, creates Group `Work`, adds `github` (Bearer) and `notion` (OAuth 2.0). Immediately, AI Agent calling `list_mcps()` or `call_tool("notion", ...)` sees and executes those exact servers using encrypted credentials & auto-refreshed OAuth tokens.
- **Workflow B (AI Agent → Panel):** User pastes a new MCP URL in chat to the AI Agent. AI Agent calls `connect_mcp({ alias: "linear", url: "...", group: "Work" })`. Immediately, refreshing `/admin` shows `linear` inside the `Work` group with all discovered tools cached.

---

## 2. Security Boundary Isolation

| Surface | Auth Mechanism | Allowed Capabilities | Forbidden Exposure |
| --- | --- | --- | --- |
| `GET /health` | Public | Liveness JSON `{ status, service }` | Never leaks secrets, server list, or env config |
| `/:secret/mcp`, `/:secret/sse` | Constant-time `SECRET_SLUG` | 6 MCP meta-tools (`connect_mcp`, `edit_mcp`, `list_mcps`, `call_tool`, `disconnect_mcp`, `read_r2_output`) | Never leaks `ENCRYPTION_KEY`, `ADMIN_PASSWORD`, raw `authHeader`, or OAuth tokens/secrets |
| `/admin` | Public login shell; protected actions via API | Renders HTML/CSS/JS shell (no server secrets embedded in HTML) | Never embeds `SECRET_SLUG`, server list, or credentials in unauthenticated HTML |
| `/api/admin/*` | `HttpOnly` HMAC-SHA256 signed session cookie + Origin/SameSite guard | Full CRUD on servers & groups, live test, OAuth start, logs, R2 viewer, authenticated gateway URL display | Never returns decrypted `encrypted_auth` or `encrypted_oauth_tokens` / `client_secret` |
| `/api/oauth/callback` | Admin session + one-time `oauth_states` CSRF `state` + PKCE `code_verifier` | Completes OAuth 2.0 token exchange & stores encrypted tokens | Rejects missing/expired/replayed `state`; blocks private IP token URLs via `validateRemoteMcpUrl` |

---

## 3. Compact Control Panel UX Layout Spec (Target for `CP-Phase-06`)

1. **Login Screen (`/admin` when unauthenticated):**
   - Clean single-card login (`Username` + `Password` or single `Admin Passkey` if username defaults to `admin`), clear inline error state, no clutter.
2. **Main Dashboard (`/admin` when authenticated):**
   - **Header (`56px` height):** `mcp-nexus` title + version pill, **Master MCP URL** quick-copy pill (`/mcp` & `/sse` toggle with show/hide secret), `+ Add MCP` button, `Logout`.
   - **Left Group Rail (`220px` desktop / horizontal chips mobile):**
     - `All MCPs (count)`
     - Dynamic Group list (`General`, `DevTools`, `Productivity`, `Research`, custom groups) with per-group counts + quick group rename/filter.
   - **Main Workspace:**
     - Search bar + Auth filter (`All` / `No Auth` / `Bearer` / `OAuth 2.0`).
     - Compact Server Cards/Rows showing: `Alias`, `Group`, `URL`, `Transport`, `Auth Status` (`None` / `Bearer Configured` / `OAuth Connected` / `OAuth Needs Auth`), `Tools Count`, and quick buttons (`Test & Sync`, `Tools`, `Edit`, `OAuth Connect`, `Delete`).
   - **Slide-Over Drawer (`Tools & Logs`):**
     - Tab 1: Discovered tools list + expandable JSON `inputSchema`.
     - Tab 2: Recent `execution_logs` (status, duration, timestamp, sanitized error, clickable R2 key viewer calling `/api/admin/r2`).
   - **Add / Edit Modal:**
     - `Alias`, `Group` (select existing or type new), `Description`, `URL`, `Transport` (`auto` | `streamable-http` | `sse`), and **Auth Mode Selector**:
       - `No Auth`
       - `Bearer / Custom Header` (password-masked input + "keep existing" / "clear auth" option)
       - `OAuth 2.0` (`Grant Type`: `authorization_code` PKCE or `client_credentials`, `Authorization URL`, `Token URL`, `Client ID`, `Client Secret`, `Scopes`, plus auto-generated `Callback URL` copy box).
