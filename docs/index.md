# `mcp-nexus` Documentation

`mcp-nexus` is a **Master MCP Gateway, Multi-Auth Proxy & Personal Web Control Panel** portable across **Cloudflare Workers** and **Node.js**. Connect your AI clients once to a single secret-protected gateway URL (`/:secret/mcp` or `/:secret/sse`), organize and authenticate unlimited remote MCP servers visually in `/admin` (No Auth, Bearer, or OAuth 2.0), or let your AI agent manage and execute servers directly in chat via 6 Master Meta-Tools.

## Documentation Map

- **[Getting Started](./getting-started/index.md)** — Prerequisites, Node.js quickstart, local D1/R2 setup, and Cloudflare Workers deployment.
- **[Guides](./guides/index.md)** — Gateway HTTP routes, **Web Control Panel (`/admin`) & OAuth 2.0**, all **6 Meta-Tools**, dual-transport proxying, and R2 offloading.
- **[Settings & Configuration](./settings/index.md)** — `wrangler.toml`, `SECRET_SLUG`, `ENCRYPTION_KEY`, `ADMIN_USERNAME` / `ADMIN_PASSWORD`, and optional local JSON persistence (`MCP_NEXUS_DATA_FILE`).
- **[Workflows](./workflows/index.md)** — End-to-end recipes for panel + chat management, OAuth 2.0 authorization, groups, credential rotation, and reading R2 outputs.
- **[Help & Reference](./help/index.md)** — Troubleshooting, FAQ, and known runtime limits.
- **[Architecture Deep Dive](./ARCHITECTURE.md)** — System diagram, 6 meta-tools spec, D1 schema (`mcp_servers`, `oauth_states`, `execution_logs`), and security architecture.
