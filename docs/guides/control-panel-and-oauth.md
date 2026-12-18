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

## 2. Managing Groups & Master Gateway Connection Hub

- **Master Gateway Hub:** Switch between **Streamable HTTP** (`/:secret/mcp`) and **SSE** (`/:secret/sse`), view live gateway health dot indicator (`Ready`), reveal or mask secret slugs, and copy connection URLs with instant 1.8-second animated checkmark feedback ("Copied!").
- **Client Compatibility Pills:** Shows verified client tags (`Claude Desktop`, `Cursor`, `Windsurf`, `Cline`, `Continue`) for rapid client onboarding.
- **KPI Metric Strip:** 4 elevated metric cards at the top of the workspace:
  - **Connected Servers:** Live count of registered remote servers.
  - **Configured Groups:** Total distinct organizational groups.
  - **Cached Tools:** Total synced MCP tool schemas ready for invocation.
  - **OAuth Security:** Real-time count of encrypted OAuth 2.0 connections with an `Encrypted` badge.
- **Dual-Theme Design System:** Switch between Light and Dark themes anytime using the Sun/Moon toggle button in the topbar, sidebar, or login screen. Theme preference is persisted in `localStorage` and automatically syncs with system `prefers-color-scheme`.
- **Groups Sidebar, Group Identity Modal & Mobile Strip:**
  - Click **+ Add** (desktop sidebar) or **+ Add Group** (mobile) to open the **Group Identity** modal with `Group Name` (`1–40` chars), `Group Description` (`0–500` chars), and `Group AI Instruction` (`0–2,000` chars).
  - Click any group in the sidebar (or mobile chip strip) to filter the table and view the **Group Context Banner** showing its description, AI instruction, and quick **Edit** action.
  - The default `General` group is protected: renaming or deleting it is disabled in the UI and rejected by the API (`400`). Deleting any other group opens an **in-page confirmation modal** and safely reassigns its servers to `General`.
  - Search matches `alias`, `short_id`, `group`, `description`, `ai_instruction`, `url`, and tool names, and combines with auth-mode tabs (`All`, `No Auth`, `Bearer`, `OAuth 2.0`).
- **Master AI Instructions Page (`AI Instructions`):**
  - Open **AI Instructions** in the sidebar (or mobile header) to edit the gateway-wide entry prompt (`<= 10,000` chars with live counter and `Last updated` timestamp) saved via `PUT /api/admin/instructions`.
  - Both desktop sidebar and mobile header show synced `Active` / `Empty` status badges.

---

## 3. Adding Servers Across All 3 Auth Modes

Click **+ Add MCP** and fill out the clean 3-section dialog (`General Configuration`, `Remote Endpoint & Transport`, and `Authentication & Security`):

- When editing an existing server, its immutable 5-character **`short_id`** pill appears in the modal header with 1-click copy.
- **General Configuration** includes a **Group** dropdown (`<select>`) listing `General` plus every added group, along with full-width **Description (optional)** (`<= 500` chars) and **AI Instruction (optional)** (`<= 2,000` chars) fields with live character counters so every server's purpose and usage rules stay clear for both humans and AI agents.

1. **No Auth (`none`):** For open/public remote MCP endpoints. Optionally check **Test connection & sync tools on save** to probe transport and cache tools immediately.
2. **Bearer / Header (`bearer`):** Enter your `Authorization` header (for example `Bearer sk-...` or `Basic ...`). The credential is encrypted with AES-256-GCM before saving; when editing later, leaving the field blank keeps the existing encrypted credential intact.
3. **OAuth 2.0 (`oauth2`):**
   - **Authorization Code (PKCE S256):** Provide `Authorization URL`, `Token URL`, `Client ID`, optional `Client Secret`, and optional space-separated `Scopes`. Register the copyable callback URL shown in the modal (`https://<your-gateway-host>/api/oauth/callback`) in your OAuth provider app (includes 1-click animated copy button). Click **Save Server** and then **Authorize** (or leave **Launch OAuth authorization after saving** checked) to sign in at the provider; tokens are encrypted at rest and automatically sync back to the dashboard.
   - **Client Credentials (M2M):** Provide `Token URL`, `Client ID`, `Client Secret`, and optional `Scopes`. `mcp-nexus` exchanges credentials directly (`POST` form-encoded) and syncs tools automatically.

---

## 4. Server Data Grid, Badges & Action Hierarchy

- **Rebalanced Columns:** Displays clickable 5-char **`short_id`** copy badge + Alias/URL + `AI` indicator pill (when `ai_instruction` is set), Group tag, Authentication chip, Transport badge, and structured Action buttons.
- **Semantic Status Chips:**
  - `Bearer Active` (soft emerald dot + border) / `Bearer Missing` (soft amber warning).
  - `OAuth Connected` (soft emerald dot) / `OAuth Pending` (soft amber warning) / `OAuth Expired` (soft red danger).
  - `No Auth` (neutral gray dot + border).
- **Action Button Hierarchy:**
  - Primary utilities (`Tools`, `Test`) in clean, bordered `.btn.btn-sm` for instant discoverability.
  - High-priority `Authorize` highlighted in primary accent when OAuth token acquisition is required.
  - Secondary `Edit` button in subtle ghost styling.
  - Danger `Delete` button with quiet default styling transitioning to soft red on hover, preventing accidental triggers.

---

## 5. Tools, Execution Logs & Enterprise Drawer Inspector

- **1-Click "Copy Schema" & AI Context Box:** Click **Tools** on any server row to open the slide-over drawer; the header displays the server's `short_id` and any configured AI instruction context, while each tool features its name, description, formatted JSON `inputSchema` with word wrapping, and an instant **"Copy Schema"** button with animated checkmark feedback.
- **Activity & R2 Logs:** Click **Activity & R2 Logs** (or **Logs** on mobile) to review recent `call_tool` runs, subtle `[agent: <name>]` caller badges, latency (`ms`), sanitized error messages, and semantic status chips.
- **1-Click "Copy Payload":** Click **Inspect R2 Output** to inspect `> 15,000`-char payloads paginated in `4,000`-character chunks, complete with a 1-click **"Copy Payload"** action button.
- **Mobile Ergonomics & Accessibility:**
  - Touch targets $\ge 42-44\text{px}$ across all mobile buttons, tabs, and form controls.
  - On viewports $\le 640\text{px}$, the slide-over drawer expands to 100% width and action buttons stack in a thumb-friendly grid.
  - Full keyboard accessibility with high-contrast `:focus-visible` outline rings (`2px solid var(--accent)`).
  - Pressing `Escape` anywhere cleanly dismisses any open modal or drawer.
