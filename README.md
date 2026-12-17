# mcp-nexus

**Master MCP Gateway, Multi-Auth Proxy & Personal Web Control Panel (`Cloudflare Workers` + `Node.js`)**

`mcp-nexus` gives your AI agents a **single, permanent Master MCP URL** (`/:secret/mcp` or `/:secret/sse`) paired with a **personal Web Control Panel** (`/admin`). Manage servers visually by group with **No Auth**, **Bearer / Header**, or **OAuth 2.0 (PKCE S256 & Client Credentials)**—or let your AI agent onboard, organize, edit, and execute any remote MCP server directly inside chat with full bi-directional database sync.

---

## Single Source of Truth (Project Documentation Index)

Read these core documents before contributing or writing code:

1. **[01 — Mission and Overview](./project/01-MISSION-AND-OVERVIEW.md)** — Mission, bi-directional Control Panel + AI Agent architecture, and supported clients.
2. **[02 — Features and Workflows](./project/02-FEATURES-AND-WORKFLOWS.md)** — The 6 Master Meta-Tools, Web Control Panel (`/admin`), Multi-Auth engine, Groups, and R2 offloading.
3. **[03 — Tech Stack and Rules](./project/03-TECH-STACK-AND-RULES.md)** — Complete technology stack, modular codebase layout, and strict engineering guardrails.
4. **[04 — Examples and References](./project/04-EXAMPLES-AND-REFERENCES.md)** — Client JSON configs, group/edit/OAuth workflows, and official references.
5. **[Architecture Blueprint](./docs/ARCHITECTURE.md)** & **[Agent Engineering Rules](./AGENTS.md)** — Technical diagrams, D1 schema, and mandatory rules.

---

## Architecture Overview

```text
User Browser (/admin)                   AI Agent (Claude, Cursor, Windsurf, Cline, Custom)
        |                                       |
        | Signed HttpOnly Cookie                | HTTPS: /:secret/mcp  or  /:secret/sse
        v                                       v
+-------------------------------------------------------------------------+
|                    mcp-nexus Gateway (Hono + TypeScript)                |
|  1. /admin + /api/admin/* + /api/oauth/callback (HMAC Auth & CSRF)     |
|  2. Constant-Time Secret Slug Guard (env.SECRET_SLUG)                   |
|  3. Master MCP Server (6 Meta-Tools + Zod Validation)                   |
|  4. Multi-Auth & Dual-Transport Proxy (Streamable HTTP -> SSE)          |
+-------------------------------+-----------------------------------------+
                                |
          +---------------------+---------------------+
          v                     v                     v
   D1 / Local Snapshots    Cloudflare R2       Remote MCP Servers
   (env.DB)                (env.STORAGE)       - No Auth
   - mcp_servers           - Offloaded         - Bearer / Header
     (groups, AES-GCM        outputs (>15k)    - OAuth 2.0 (PKCE S256 /
      auth/OAuth, tools)                         Client Credentials +
   - oauth_states                                Refresh Rotation)
   - execution_logs
```

---

## Key Features

- **Personal Web Control Panel (`/admin`):** Compact, mobile-responsive dashboard with first-run setup / admin login, left Group sidebar, live search & auth filters, Master URL masking & copy widget, live connection testing, Add/Edit modal for all 3 auth modes, and slide-over Tools / Execution Logs / R2 Output drawer.
- **6 Bi-Directional Master Meta-Tools:** AI agents get full control via `connect_mcp`, `edit_mcp`, `list_mcps`, `call_tool`, `disconnect_mcp`, and `read_r2_output`—synced live with the Control Panel.
- **Group-Wise Organization:** Organize MCP servers into custom groups (`Work`, `DevTools`, `General`, etc.) in both `/admin` and AI agent `list_mcps({ group })` / `edit_mcp`.
- **Multi-Auth Support (None / Bearer / OAuth 2.0):** Built-in OAuth 2.0 Authorization Code (`PKCE S256`), Client Credentials (`M2M`), and transparent pre-expiry token refresh, alongside encrypted Bearer/custom headers and unauthenticated servers.
- **Dual-Transport Auto-Detection & SSRF Protection:** Probes **Streamable HTTP** first and falls back to **SSE**, while blocking private IPs, localhost, CGNAT, and unsafe redirects across outbound MCP and OAuth requests.
- **15,000-Char R2 Payload Offloading:** Saves large tool outputs to Cloudflare R2 (`STORAGE`) and returns a safe preview + object key for paginated inspection via `read_r2_output` or `/admin`.
- **AES-256-GCM Credential Encryption:** Encrypts Bearer headers, OAuth client secrets, and OAuth tokens at rest using Web Crypto (`crypto.subtle`) and redacts secrets from all errors and logs.

---

## Tech Stack

- **Web Runtime:** Cloudflare Workers ES Modules (`src/`) & Node.js runtime (`server.ts` via `@hono/node-server`)
- **Framework & SDKs:** `hono`, `@modelcontextprotocol/sdk`, `zod`
- **Storage:** Cloudflare D1 (`DB`) & Cloudflare R2 (`STORAGE`), plus optional atomic local JSON persistence (`MCP_NEXUS_DATA_FILE`) in Node dev mode
- **Cryptography:** Web Standard `crypto.subtle` (AES-256-GCM, PBKDF2-SHA256, HMAC-SHA256, SHA-256 PKCE) & `crypto.getRandomValues`
- **Testing & Tooling:** TypeScript (`strict: true`), Vitest (`npm test`), TSX

---

## Quickstart (Node.js Local / Preview Mode)

```bash
npm install
cp .env.example .env   # Optional: set SECRET_SLUG, ENCRYPTION_KEY, ADMIN_PASSWORD, MCP_NEXUS_DATA_FILE
npm run dev            # Starts http://0.0.0.0:3000 (browser "/" -> "/admin")
```

Open `http://localhost:3000` in your browser to create/sign in to your Admin account, add MCP servers with No Auth / Bearer / OAuth 2.0, and copy your Master MCP Gateway URL (`http://localhost:3000/<SECRET_SLUG>/mcp`).

---

## License

Licensed under the [MIT License](LICENSE).
