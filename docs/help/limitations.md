# Known Limitations

- **Publicly Routable Remote MCP & OAuth URLs Only:** For SSRF protection, `mcp-nexus` blocks `localhost`, `*.local`, loopback, private IPv4/IPv6, CGNAT (`100.64.0.0/10`), and multicast/reserved ranges across both MCP URLs and OAuth `authorizationUrl` / `tokenUrl` endpoints (including HTTP redirect hops, max 3).
- **Request & Execution Bounds:**
  - Maximum inbound HTTP body (`Content-Length`): `1 MiB` (`1,048,576` bytes) on `/api/admin/*` and `/:secret/*`.
  - Outbound timeouts: `12s` connect & OAuth token fetch, `15s` `tools/list`, `25s` `tools/call`.
  - Maximum R2 object size readable via `read_r2_output`: `10 MiB` (`MAX_R2_READ_BYTES`).
- **OAuth Redirect Callback Must Be Publicly Reachable by Browser:** To complete `authorization_code` OAuth 2.0 consent, register `<origin>/api/oauth/callback` in your OAuth provider while signed into `/admin` in the same browser session.
- **Single-Operator Architecture:** Designed for one personal/team administrator (`ADMIN_USERNAME`/`ADMIN_PASSWORD`) and one shared gateway `SECRET_SLUG` rather than multi-tenant isolated accounts.
- **Ephemeral vs. Persistent Local State:** In Node mode (`server.ts`), state lives in memory unless `MCP_NEXUS_DATA_FILE` (plus a static `ENCRYPTION_KEY`) is configured; Cloudflare Workers deployments persist state in Cloudflare D1 & R2.
