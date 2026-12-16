# Known Limitations

- **Publicly Routable Remote MCPs Only:** For SSRF protection, `mcp-nexus` blocks `localhost`, `*.local`, loopback, private IPv4/IPv6, CGNAT (`100.64.0.0/10`), and multicast/reserved IP ranges—both on the initial URL and on HTTP redirects (max 3 hops). Local-only stdio MCP servers cannot be reached directly from Cloudflare Workers without a public HTTPS tunnel.
- **Request & Execution Bounds:**
  - Maximum inbound HTTP request body (`Content-Length`): `1 MiB` (`1,048,576` bytes).
  - Outbound timeouts: `12s` connect, `15s` `tools/list`, `25s` `tools/call`.
  - Maximum R2 object size readable via `read_r2_output`: `10 MiB` (`MAX_R2_READ_BYTES`) to stay safely within Cloudflare Workers' `128 MB` isolate memory ceiling.
- **Single-Tenant Secret Slug:** `mcp-nexus` uses one shared `SECRET_SLUG` per Worker deployment rather than multi-tenant OAuth accounts.
- **Stateless Transport Per Request:** Each inbound HTTP request instantiates a fresh stateless `McpServer` + `WebStandardStreamableHTTPServerTransport` and closes it upon completion/abort; long-lived server-initiated push notifications outside a request lifecycle are not persisted across Worker isolates.
