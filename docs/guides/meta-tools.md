# Master Meta-Tools Reference

`mcp-nexus` exposes **6 meta-tools** (`src/server.ts`) so your AI agent has full bi-directional parity with the `/admin` Control Panel—managing groups, auth modes, metadata edits, and tool calls without flooding its top-level tool context.

> **Opt-In Per-Agent Scoping:** When an MCP client connects with `?readonly=true` (or `x-mcp-readonly: true`), `connect_mcp`, `edit_mcp`, and `disconnect_mcp` return `{ isError: true }` (`Read-only agent mode: tool '<name>' is disabled for this connection.`). When `?groups=...` (or `x-mcp-groups`) is active, `list_mcps` and `call_tool` are restricted to servers in those groups.

## 1. `connect_mcp`
Connect or update a remote MCP server, auto-detect its transport, encrypt any `authHeader` with AES-256-GCM, and cache discovered tool schemas in D1. Disabled when `?readonly=true`.

- **Inputs:**
  - `alias` (`string`, required): `1–64` chars matching `/^[a-zA-Z0-9_-]+$/` (e.g., `"github"`, `"gitea"`).
  - `url` (`string`, required): Valid public `http://` or `https://` remote MCP URL.
  - `authHeader` (`string`, optional): Full `Authorization` header value (e.g., `"Bearer ..."`).
  - `transport` (`"auto" | "streamable-http" | "sse"`, optional): Default `"auto"`.
  - `clearAuth` (`boolean`, optional): Default `false`. Preserves stored Bearer or OAuth 2.0 credentials on reconnect unless `clearAuth: true`.
  - `group` (`string`, optional): `1–40` chars, default `"General"`.
  - `description` (`string`, optional): Up to `500` chars summarizing server purpose.
  - `authType` (`"none" | "bearer" | "oauth2"`, optional): Explicitly set auth mode (automatically inferred from `authHeader` or existing record when omitted).

## 2. `edit_mcp`
Modify a registered MCP server's alias, group, description, endpoint URL, transport, or Bearer credentials without removing/re-adding from scratch. Disabled when `?readonly=true`.

- **Inputs:**
  - `alias` (`string`, required): Current registered server alias.
  - `newAlias` (`string`, optional): Rename alias (`UNIQUE` collision checked).
  - `group` (`string`, optional): Move server to another group (`1–40` chars).
  - `description` (`string`, optional): Update server note (`0–500` chars).
  - `url` (`string`, optional): New SSRF-checked remote MCP URL.
  - `transport` (`"auto" | "streamable-http" | "sse"`, optional).
  - `authHeader` (`string`, optional): Set or rotate encrypted Bearer/Header secret (switches `authType` to `"bearer"`).
  - `clearAuth` (`boolean`, optional): Default `false`. Clears stored Bearer/OAuth credentials (`authType` -> `"none"`).
  - `refreshTools` (`boolean`, optional): Default `false`. Re-probes the remote server and refreshes `tools_cache` using current/resolved auth.

## 3. `list_mcps`
List connected remote MCP servers filtered by alias and/or group, showing `Group`, `Auth Mode` (`oauth2 (connected|pending|expired)` / `bearer` / `none`), transport, and cached tools without exposing secrets. Automatically filtered when `?groups=` is active.

- **Inputs (all optional):**
  - `alias` (`string`, optional): Filter results to a single server alias (`isError: true` if not found or outside `?groups=`).
  - `group` (`string`, optional): Filter results to a specific group name.
  - `includeSchemas` (`boolean`, optional): Default `true`. Set to `false` for compact overview omitting JSON `inputSchema`.

## 4. `call_tool`
Proxy a tool call to a connected remote MCP server—automatically resolving `none`, decrypted `bearer`, or `oauth2` (with single-flight pre-expiry refresh deduplication and 1-time automatic `401 Unauthorized` forced-refresh retry)—log execution telemetry (including optional `?agent=` attribution) in `execution_logs`, and offload outputs `> 15,000` chars to R2.

- **Inputs:**
  - `alias` (`string`, required): Registered server alias (must belong to `?groups=` if agent scoping is active).
  - `toolName` (`string`, required): Target tool name on the remote MCP server.
  - `args` (`Record<string, unknown>`, optional): JSON arguments object (default `{}`).
- **Safety:** All Bearer headers, OAuth access/refresh tokens, and client secrets are redacted via `redactSensitiveText` **before** returning errors, writing `execution_logs`, or offloading to R2.

## 5. `disconnect_mcp`
Permanently remove a registered remote MCP server, its encrypted credentials/OAuth config/tokens, and its cached tool schemas from D1. Disabled when `?readonly=true`.

- **Inputs:**
  - `alias` (`string`, required): Server alias to delete.

## 6. `read_r2_output`
Read paginated slices of an oversized tool output offloaded to Cloudflare R2 (`STORAGE`).

- **Inputs:**
  - `key` (`string`, required): Exact R2 object key returned by `call_tool` (must start with `outputs/`).
  - `offset` (`integer >= 0`, optional): Starting character offset (default `0`).
  - `limit` (`integer 1..15000`, optional): Maximum characters to return (default `12000`).
