# Troubleshooting

| Symptom / Error | Cause | Fix |
| --- | --- | --- |
| `Too many login attempts (429)` on `/api/admin/login` | Exceeded 10 failed login attempts within 5 minutes | Wait for the `Retry-After` window to expire before retrying with the correct credentials. |
| `Forbidden cross-origin request (403)` | Request `Origin`/`Referer` host does not match server `Host` | Access `/admin` directly from the same origin/host URL and avoid cross-site form posts. |
| `OAuth 2.0 authorization required or expired` on `call_tool` | OAuth server has no token yet or refresh token was revoked | Open `/admin`, click **Authorize** / **Re-Auth** on that alias, and finish provider sign-in. |
| `500 {"error":"Server misconfigured"}` | `SECRET_SLUG` missing/empty in environment | Set `SECRET_SLUG` in `.env`/`.dev.vars` or via `npx wrangler secret put SECRET_SLUG`. |
| `404 {"error":"Not found"}` on `/:secret/mcp` | URL slug does not match `SECRET_SLUG` | Copy the exact Gateway URL directly from the `/admin` top bar (`Show URL` / `Copy URL`). |
| `Failed to decrypt secret` after restart | `MCP_NEXUS_DATA_FILE` reloaded after ephemeral random `ENCRYPTION_KEY` changed | Always set a fixed `ENCRYPTION_KEY` in `.env` whenever `MCP_NEXUS_DATA_FILE` is enabled. |
| `Blocked remote MCP URL target` | Remote MCP or OAuth URL targets `localhost`, `.local`, or private/CGNAT/multicast IP | Use a publicly routable `https://` (or `http://`) endpoint. |
| `timed out after 12s / 15s / 25s` | Remote MCP or OAuth token endpoint stalled | Check remote server availability or set explicit transport (`streamable-http` or `sse`). |
