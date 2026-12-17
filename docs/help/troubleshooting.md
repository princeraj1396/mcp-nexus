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
| `Partial Cloudflare credentials` during `npm run build:pages` | Only one of `CLOUDFLARE_API_TOKEN` or `CLOUDFLARE_ACCOUNT_ID` was set | Provide **both** variables together, or leave both unset to skip remote Cloudflare provisioning. |
| `R2 bucket ... unavailable (409)` | Default R2 bucket name collides globally on Cloudflare R2 | Set `CF_R2_BUCKET_NAME` to a globally unique bucket name in build env vars. |
| `503` (`UNBOUND_D1` / `UNBOUND_R2`) or `"Cloudflare Bindings Pending"` on `/admin` right after Build #1 | Cloudflare Dashboard attaches newly created Pages D1/R2 bindings & secrets starting on the next deploy | Click **Retry deployment** once after Build #1 finishes (or deploy via `npm run deploy:pages`), then click **Check Status Again**. While setup/bindings are pending, browser visits to `/admin/` or any non-API path automatically redirect to `/admin`. |
| `GET /` serves blank directory instead of redirecting to `/admin` on Pages | Custom `dist/index.html` bypassed `functions/[[path]].ts` | Always run `npm run build:pages` (`scripts/cf-build-pages.mjs` removes `dist/index.html` and writes `dist/_routes.json`). |
| `Remote MCP rate limited (HTTP 429 Too Many Requests). Retry after ~Ns.` | Upstream remote MCP server rate-limited concurrent requests | Wait the indicated `Retry-After` interval before retrying `call_tool`; `mcp-nexus` intentionally skips SSE fallback on `429` to avoid burning extra quota. |
| `Remote MCP upstream unavailable (HTTP 502 / 503 / 504 ...)` | Upstream server returned a gateway error during execution | Read-only `connect_mcp` / discovery retries transient `5xx` once automatically; mutating `call_tool` calls never auto-retry so inspect remote server state before retrying manually. |
| `Read-only agent mode: tool '<name>' is disabled for this connection.` | Agent connected with `?readonly=true` (or `x-mcp-readonly: true`) attempted `connect_mcp`, `edit_mcp`, or `disconnect_mcp` | Remove `?readonly=true` for administrative agents, or make registry changes in `/admin`. |
| `Access denied: MCP server '<alias>' belongs to group '...', which is outside this agent's allowed groups` | Agent connected with `?groups=...` (or `x-mcp-groups`) tried calling an out-of-scope server | Include the server's group in `?groups=...` or move the server into an allowed group in `/admin`. |
