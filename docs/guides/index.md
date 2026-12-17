# Guides

Deep-dive usage guides for operators and AI agents using `mcp-nexus`:

- **[Control Panel (`/admin`) & Multi-Auth OAuth 2.0](./control-panel-and-oauth.md)** — Admin authentication, Groups sidebar, Master URL copy bar, No-Auth / Bearer / OAuth 2.0 (PKCE S256 & Client Credentials) setup, and Logs/R2 Inspector.
- **[Gateway Overview](./gateway-overview.md)** — HTTP routes (`/admin`, `/api/admin/*`, `/api/oauth/callback`, `/:secret/*`), constant-time secret-path auth, CSP/security headers, and 1 MiB limits.
- **[Meta-Tools Reference](./meta-tools.md)** — Exact parameters, behavior, and error handling for all 6 Master MCP meta-tools (`connect_mcp`, `edit_mcp`, `list_mcps`, `call_tool`, `disconnect_mcp`, `read_r2_output`).
- **[Transport, SSRF Guard & Storage](./transport-and-storage.md)** — Dual-transport auto-detection, SSRF/redirect protection, timeouts, D1 persistence, and R2 offloading.
