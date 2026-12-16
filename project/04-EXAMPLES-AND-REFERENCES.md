# 04 — Examples and Official References

## Example 1: Client Configuration (Claude Desktop / Cursor / Windsurf)

Connect your AI client **once** to `mcp-nexus` using your secret path URL. No custom client-side authorization headers are needed:

### Streamable HTTP (Recommended)
```json
{
  "mcpServers": {
    "mcp-nexus": {
      "url": "https://mcp-nexus.your-subdomain.workers.dev/<YOUR_SECRET_SLUG>/mcp"
    }
  }
}
```

### Legacy SSE Fallback
```json
{
  "mcpServers": {
    "mcp-nexus": {
      "url": "https://mcp-nexus.your-subdomain.workers.dev/<YOUR_SECRET_SLUG>/sse"
    }
  }
}
```

---

## Example 2: Real Chat Workflow — Connecting a Remote MCP

**User Prompt:**
> "Connect my Gitea MCP server as alias `gitea` at `https://mcp.example.com/gitea` using auth header `Bearer gitea_pat_xxxxxxxxx`."

**Internal Master Tool Call (`connect_mcp`):**
```json
{
  "name": "connect_mcp",
  "arguments": {
    "alias": "gitea",
    "url": "https://mcp.example.com/gitea",
    "authHeader": "Bearer gitea_pat_xxxxxxxxx"
  }
}
```

**What `mcp-nexus` Does:**
1. Probes `https://mcp.example.com/gitea` with Streamable HTTP (falling back to SSE if needed).
2. Runs MCP `initialize` + `tools/list` with the provided `Authorization` header.
3. Encrypts `Bearer gitea_pat_xxxxxxxxx` via AES-256-GCM using `env.ENCRYPTION_KEY`.
4. Stores the server record, encrypted header, and cached tool schemas in D1 `mcp_servers`.

**Agent Confirmation Response:**
> "Connected `gitea` via `streamable-http` and cached 18 tools in `mcp-nexus` (including `list_issues`, `create_or_update_file`, `repo_read`, and `pull_request_read`). Your auth token is encrypted at rest and ready for future sessions."

---

## Example 3: Real Chat Workflow — Discovering & Executing Remote Tools

In a brand-new chat session (or on a different machine/client connected to `mcp-nexus`), the user no longer needs to provide URLs or tokens:

**User Prompt:**
> "Check my connected MCP servers and list all open issues in `vibtools/mcp-nexus`."

**Step 1 — Discover Available Tools (`list_mcps`):**
```json
{
  "name": "list_mcps",
  "arguments": {}
}
```

**Step 2 — Execute Remote Tool (`call_tool`):**
```json
{
  "name": "call_tool",
  "arguments": {
    "alias": "gitea",
    "toolName": "list_issues",
    "args": {
      "owner": "vibtools",
      "repo": "mcp-nexus",
      "state": "open"
    }
  }
}
```

**What `mcp-nexus` Does:**
1. Fetches `gitea` from D1 and decrypts its auth header in memory.
2. Proxies `tools/call` to `https://mcp.example.com/gitea`.
3. Records status and duration in D1 `execution_logs`.
4. Returns the remote tool result to the agent.

---

## Example 4: Handling Oversized Output via Cloudflare R2

Suppose a remote tool returns an **80 KB** JSON repository tree or build log (exceeding the **15,000-character** threshold).

**What `call_tool` Returns Instead of Crashing Context:**
```json
{
  "offloaded": true,
  "r2Key": "outputs/2026-12-17T04-20-00Z-gitea-get_repository_tree.json",
  "totalCharacters": 81920,
  "preview": "{\"tree\":[{\"path\":\"README.md\",\"type\":\"blob\"}... (truncated at 2,000 chars)",
  "instruction": "Full output saved to R2. Call read_r2_output with the r2Key above to inspect specific sections."
}
```

**Follow-Up Tool Call (`read_r2_output`):**
```json
{
  "name": "read_r2_output",
  "arguments": {
    "key": "outputs/2026-12-17T04-20-00Z-gitea-get_repository_tree.json"
  }
}
```

The agent retrieves the stored payload safely in controlled chunks and answers the user's question without overflowing the context window.

---

## Official Technical References

- **Model Context Protocol (MCP) Specification:** [https://modelcontextprotocol.io/specification](https://modelcontextprotocol.io/specification) — Transports (Streamable HTTP & SSE), JSON-RPC lifecycle, and Tools capability.
- **MCP TypeScript SDK (`@modelcontextprotocol/sdk`):** [https://github.com/modelcontextprotocol/typescript-sdk](https://github.com/modelcontextprotocol/typescript-sdk) — Official TypeScript client/server SDK for MCP.
- **Cloudflare Agents SDK & Remote MCP Servers:** [https://developers.cloudflare.com/agents/](https://developers.cloudflare.com/agents/) — Building stateful/stateless agents and Remote MCP Servers (`McpAgent`) on Cloudflare Workers.
- **Cloudflare Workers Documentation:** [https://developers.cloudflare.com/workers/](https://developers.cloudflare.com/workers/) — V8 Isolate runtime, ES Modules, and Web Crypto API (`crypto.subtle`).
- **Cloudflare D1 Documentation:** [https://developers.cloudflare.com/d1/](https://developers.cloudflare.com/d1/) — Serverless SQLite database, prepared statements, and Wrangler D1 CLI commands.
- **Cloudflare R2 Documentation:** [https://developers.cloudflare.com/r2/](https://developers.cloudflare.com/r2/) — S3-compatible edge object storage and Workers R2 bindings (`put` / `get`).
- **Wrangler CLI Documentation:** [https://developers.cloudflare.com/workers/wrangler/](https://developers.cloudflare.com/workers/wrangler/) — Local development (`wrangler dev`), secrets (`wrangler secret put`), and deployment (`wrangler deploy`).
- **Hono Web Framework (Cloudflare Workers):** [https://hono.dev/docs/getting-started/cloudflare-workers](https://hono.dev/docs/getting-started/cloudflare-workers) — Lightweight edge routing and middleware for Workers.
