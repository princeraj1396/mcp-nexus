# Module Map — Phase 6 (Master MCP Server & Hono HTTP Gateway)

## `src/server.ts`
Master MCP Server factory using `@modelcontextprotocol/sdk/server/mcp.js` and `zod`:
- **`createMasterMcpServer(env: Env): McpServer`**: Instantiates `McpServer({ name: "mcp-nexus", version: "1.0.0" })` and registers the 5 Master Meta-Tools:
  1. `connect_mcp(alias, url, authHeader?, transport?)` — validates `ENCRYPTION_KEY` when auth is supplied, calls `discoverRemoteMcp`, encrypts `authHeader` via `encryptSecret`, upserts into D1 via `upsertMcpServer`, returns summary of discovered tools.
  2. `list_mcps()` — reads active servers from D1 via `listMcpServers` (omitting `encrypted_auth`) and formats each server's metadata and cached tool schemas (`name`, `description`, `inputSchema`).
  3. `call_tool(alias, toolName, args?)` — resolves server via `getMcpServerByAlias`, decrypts `encrypted_auth` in memory if present, invokes `executeRemoteTool`, offloads >15,000-char responses via `offloadLargeOutputIfNeeded`, logs telemetry via `logToolExecution`, and returns structured MCP output.
  4. `disconnect_mcp(alias)` — deletes server via `deleteMcpServer` and confirms removal or returns a structured not-found error.
  5. `read_r2_output(key, offset?, limit?)` — reads paginated R2 chunks via `readR2Output` with range/pagination metadata.

## `src/index.ts`
Cloudflare Workers ES Module HTTP entry point built on `hono`:
- **`GET /health`**: Public health check returning `{ status: "ok", service: "mcp-nexus" }`.
- **`/:secret/*` middleware**: Validates `c.env.SECRET_SLUG` is configured (else 500) and checks `constantTimeEqual(secret, c.env.SECRET_SLUG)` (else 404).
- **`ALL /:secret/mcp` & `ALL /:secret/sse`**: Stateless MCP request handler creating a per-request `createMasterMcpServer(c.env)` and `WebStandardStreamableHTTPServerTransport({ sessionIdGenerator: undefined })`, connecting them, and delegating to `transport.handleRequest(c.req.raw)`.
- **Fallback handlers**: `notFound` (404 JSON) and `onError` (500 JSON without leaking internal stack traces).
