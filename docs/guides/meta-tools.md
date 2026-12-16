# Master Meta-Tools Reference

`mcp-nexus` exposes exactly **5 meta-tools** (`src/server.ts`) so your AI client's tool list stays compact regardless of how many remote MCP servers you connect.

## 1. `connect_mcp`
Connect or update a remote MCP server, auto-detect its transport, encrypt any `authHeader` with AES-256-GCM, and cache discovered tool schemas in D1.

- **Inputs:**
  - `alias` (`string`, required): `1–64` chars matching `/^[a-zA-Z0-9_-]+$/` (e.g., `"github"`, `"gitea"`).
  - `url` (`string`, required): Valid public `http://` or `https://` remote MCP URL.
  - `authHeader` (`string`, optional): Full `Authorization` header value (e.g., `"Bearer ..."`).
  - `transport` (`"auto" | "streamable-http" | "sse"`, optional): Default `"auto"`.
  - `clearAuth` (`boolean`, optional): Default `false`. When `authHeader` is omitted and `clearAuth` is `false`, existing encrypted credentials for that alias are preserved and reused on reconnect; set `clearAuth: true` to explicitly clear stored credentials.

## 2. `list_mcps`
List connected remote MCP servers and their cached tools without exposing encrypted credentials (`has_auth` boolean only).

- **Inputs (all optional):**
  - `alias` (`string`, optional): `1–64` chars; filter results to a single server alias. Returns `isError: true` if not found.
  - `includeSchemas` (`boolean`, optional): Default `true`. Set to `false` for a compact overview (tool names and descriptions only, omitting full JSON `inputSchema`).

## 3. `call_tool`
Proxy a tool call to a connected remote MCP server, log telemetry to D1 `execution_logs`, and offload outputs `> 15,000` characters to R2.

- **Inputs:**
  - `alias` (`string`, required): Registered server alias.
  - `toolName` (`string`, required): Target tool name on the remote MCP server.
  - `args` (`Record<string, unknown>`, optional): JSON arguments object (default `{}`).
- **Safety:** Remote `isError` outputs are redacted via `redactSensitiveText` **before** R2 offloading and D1 logging.

## 4. `disconnect_mcp`
Permanently remove a registered remote MCP server, its encrypted auth header, and its cached tool schemas from D1.

- **Inputs:**
  - `alias` (`string`, required): Server alias to delete. Returns `isError: true` if not found.

## 5. `read_r2_output`
Read paginated slices of an oversized tool output offloaded to Cloudflare R2.

- **Inputs:**
  - `key` (`string`, required): Exact R2 object key returned by `call_tool` (must start with `outputs/`).
  - `offset` (`integer >= 0`, optional): Starting character offset (default `0`).
  - `limit` (`integer 1..15000`, optional): Maximum characters to return (default `12000`).
