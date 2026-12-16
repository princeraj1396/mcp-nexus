# `mcp-nexus` Documentation

`mcp-nexus` (`v1.0.0`) is a **headless Master MCP Gateway & Dynamic Proxy** running on Cloudflare Workers. Instead of maintaining static per-server MCP entries in every AI client, you connect your AI client once to a single secret-protected URL and dynamically onboard, inspect, call, and remove remote MCP servers at runtime via natural language.

## Documentation Map

- **[Getting Started](./getting-started/index.md)** — Prerequisites, installation, local D1/R2 setup, and Cloudflare Workers deployment.
- **[Guides](./guides/index.md)** — Gateway architecture, complete reference for all 5 meta-tools, dual-transport proxying, and R2 offloading.
- **[Settings & Configuration](./settings/index.md)** — `wrangler.toml` bindings, required secrets (`SECRET_SLUG`, `ENCRYPTION_KEY`), and security headers/limits.
- **[Workflows](./workflows/index.md)** — End-to-end recipes for onboarding servers, rotating/clearing credentials, context-safe discovery, and reading large R2 outputs.
- **[Help & Reference](./help/index.md)** — Troubleshooting, FAQ, and known Cloudflare Workers Free Tier limitations.
- **[Architecture Deep Dive](./ARCHITECTURE.md)** — Internal system design, D1 schema, cryptographic model, and runtime guarantees.
