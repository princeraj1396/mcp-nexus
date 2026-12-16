# Troubleshooting

| Symptom / Error | Cause | Fix |
| --- | --- | --- |
| `500 {"error":"Server misconfigured"}` | `SECRET_SLUG` is missing or empty in `.dev.vars` or Cloudflare Secrets | Set `SECRET_SLUG` in `.dev.vars` (local) or run `npx wrangler secret put SECRET_SLUG` (production). |
| `404 {"error":"Not found"}` on `/:secret/mcp` | URL slug does not match `SECRET_SLUG` | Verify the exact slug in your AI client URL (`/:secret/mcp` or `/:secret/sse`). |
| `413 {"error":"Payload too large"}` | Request `Content-Length` exceeds `1,048,576` bytes (1 MiB) | Reduce the JSON-RPC request payload size under 1 MiB. |
| `ENCRYPTION_KEY is not set in Worker environment` | `ENCRYPTION_KEY` is missing when connecting/calling an authenticated server | Set `ENCRYPTION_KEY` in `.dev.vars` or via `npx wrangler secret put ENCRYPTION_KEY`. |
| `Failed to decrypt secret` | `ENCRYPTION_KEY` was changed after credentials were stored | Restore the original `ENCRYPTION_KEY`, or re-run `connect_mcp` with the `authHeader` to re-encrypt under the new key. |
| `Blocked remote MCP URL target` | Target URL (or redirect hop) points to `localhost`, `.local`, or a private/CGNAT/multicast IP | Use a publicly routable `https://` (or `http://`) remote MCP endpoint. |
| `timed out after 12s / 15s / 25s` | Remote MCP server stalled during handshake, `tools/list`, or `tools/call` | Verify remote server health, or specify `"transport": "streamable-http"` / `"sse"` explicitly to skip auto-fallback delay. |
| `R2 object ... is too large to read safely` | Offloaded R2 object exceeds `10 MiB` (`MAX_R2_READ_BYTES`) | Inspect or download the object directly from Cloudflare Dashboard -> R2 -> `mcp-nexus-storage`. |
