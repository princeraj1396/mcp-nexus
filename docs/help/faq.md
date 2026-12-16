# Frequently Asked Questions (FAQ)

### Why does `mcp-nexus` have no web UI or admin dashboard?
By design, `mcp-nexus` is strictly headless and API-only to keep the attack surface minimal, cold starts instant, and bundle size tiny. Cloudflare Dashboard's built-in **D1 Studio** and **R2 Object Explorer** provide direct inspection of `mcp_servers`, `execution_logs`, and offloaded R2 files.

### Are remote API tokens ever returned to the AI model or logged?
No. `authHeader` values are encrypted with AES-256-GCM before storage in D1 (`encrypted_auth`), `list_mcps` projects only a boolean `has_auth`, and all error messages (including `app.onError`, D1 `execution_logs`, and oversized remote `isError` payloads before R2 offloading) are scrubbed by `redactSensitiveText`.

### What happens if I reconnect an alias without passing `authHeader`?
By default (`clearAuth: false`), `connect_mcp` preserves and reuses the existing encrypted credential stored in D1. Pass `clearAuth: true` only when you want to explicitly remove stored authentication.

### Can I use both Streamable HTTP and SSE remote MCP servers?
Yes. In `"auto"` mode (default), `mcp-nexus` tries Streamable HTTP first and falls back to SSE automatically.
