# Module Map — Phase 5 (Remote MCP Proxy & Dual-Transport Engine)

## `src/proxy/transport.ts`
Remote MCP transport auto-detection and SSRF guard using `@modelcontextprotocol/sdk`:
- **`validateRemoteMcpUrl(rawUrl)`**: Parses URL, enforces `http:` / `https:`, and blocks `localhost`, `*.localhost`, `*.local`, `127.0.0.1`, `0.0.0.0`, `::1`, `[::1]`, IPv4-mapped loopback/private IPv6, and private IPv4 ranges (`10.*`, `127.*`, `172.16-31.*`, `192.168.*`, `169.254.*`, `0.*`).
- **`connectWithDualTransport(rawUrl, authHeader?, preferredTransport = "auto")`**:
  - Attaches `Authorization` header via `requestInit` and an auth-injecting `fetch` wrapper when `authHeader` is provided.
  - Enforces a 12-second connection timeout (`Promise.race`) and closes failed clients cleanly.
  - Supports explicit `"streamable-http"`, explicit `"sse"`, or `"auto"` (tries `StreamableHTTPClientTransport` first, falls back to `SSEClientTransport`).
  - Returns `{ client, resolvedTransport, cleanup }`.

## `src/proxy/client.ts`
High-level remote MCP operations built on `connectWithDualTransport`:
- **`discoverRemoteMcp(url, authHeader?, preferredTransport = "auto")`**: Connects, executes `client.listTools()`, maps results to `CachedToolSchema[]`, closes cleanly in `finally`, and returns `{ tools, resolvedTransport }`.
- **`executeRemoteTool({ url, authHeader?, transportType, toolName, args? })`**: Connects, executes `client.callTool()`, converts `result.content` into a unified `rawText` string (extracting text items and JSON-stringifying non-text items), closes cleanly in `finally`, and returns `{ content, isError, rawText }`.
