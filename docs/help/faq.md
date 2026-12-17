# Frequently Asked Questions (FAQ)

### How do the `/admin` Control Panel and AI Agent work together?
Both surfaces read and write to the same `env.DB` (`mcp_servers`, `execution_logs`) and `env.STORAGE` (R2). Servers added or authorized via OAuth 2.0 in `/admin` appear immediately in `list_mcps` and work in `call_tool`, while servers added or reorganized by your AI agent (`connect_mcp` / `edit_mcp`) appear immediately in `/admin`.

### Are remote Bearer tokens or OAuth client secrets ever returned to the AI model or browser?
No. Bearer headers, OAuth client configs, and OAuth tokens are encrypted with AES-256-GCM before database storage. `list_mcps` and `/api/admin/servers` expose only boolean `has_auth` / `oauth_status` flags, `/admin` leaves credential inputs blank on Edit unless you replace them, and `redactSensitiveText` strips secrets from errors, logs, and R2 payloads.

### How does `/admin` login work in local development vs. production?
If `ADMIN_PASSWORD` is configured in environment secrets, `/admin` prompts you to sign in directly. In local Node development when `ADMIN_PASSWORD` is omitted (`ALLOW_ADMIN_SETUP=true`), `/admin` displays a one-time first-run account setup form.

### Do my servers persist across Node.js server restarts?
By default, `server.ts` runs in-memory D1/R2 mocks for zero-config startup. Set static `SECRET_SLUG`, `ENCRYPTION_KEY`, `ADMIN_PASSWORD`, and `MCP_NEXUS_DATA_FILE=.data/mcp-nexus-state.json` to persist servers, logs, and R2 payloads atomically on disk across restarts (Cloudflare Workers deployments use durable Cloudflare D1 + R2).

### Can I use both Streamable HTTP and SSE remote MCP servers?
Yes. In `"auto"` mode (default), `mcp-nexus` tries Streamable HTTP first and falls back to SSE automatically.
