# Common Workflows

## 1. Onboard a New Remote MCP Server
Ask your AI agent to connect a remote server:
- Call `connect_mcp` with `{ "alias": "github", "url": "https://your-mcp.example.com/mcp", "authHeader": "Bearer <token>" }`.
- `mcp-nexus` auto-detects Streamable HTTP or SSE, encrypts the token at rest in D1, and caches all discovered tool schemas.

## 2. Refresh Cached Tools Without Re-Entering Credentials
When a remote MCP server adds or updates tools:
- Call `connect_mcp` with `{ "alias": "github", "url": "https://your-mcp.example.com/mcp" }` (omitting `authHeader` and leaving `clearAuth` as default `false`).
- `mcp-nexus` decrypts and reuses the stored credential for discovery and preserves `encrypted_auth` in D1.

## 3. Rotate or Remove Stored Credentials
- **Rotate token:** Call `connect_mcp` with the same `alias` and a new `authHeader`.
- **Clear token (switch to unauthenticated):** Call `connect_mcp` with the same `alias`, omit `authHeader`, and pass `"clearAuth": true`.

## 4. Context-Safe Discovery When Many Servers Are Connected
1. Call `list_mcps` with `{ "includeSchemas": false }` to get a compact list of all aliases and tool names/descriptions without full JSON schemas.
2. Call `list_mcps` with `{ "alias": "github", "includeSchemas": true }` to inspect the full `inputSchema` for only the server you need.

## 5. Read an Oversized Tool Output from R2
When `call_tool` returns `[Output Offloaded to R2]` with an `R2 Key` (e.g., `outputs/1734...-github-search-a1b2c3d4.txt`) and a `2,000`-char preview:
- Call `read_r2_output` with `{ "key": "<R2 Key>", "offset": 2000, "limit": 12000 }`.
- Repeat using the returned `Next Offset` until `Has More` is `false`.
