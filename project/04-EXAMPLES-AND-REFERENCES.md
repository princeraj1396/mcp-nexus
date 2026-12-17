# 04 — Examples and Official References

## Example 1: Client Configuration (Claude Desktop / Cursor / Windsurf)

Copy your Master Gateway URL directly from the top bar of the `/admin` Control Panel and paste it once into your AI client:

### Streamable HTTP (Recommended)
```json
{
  "mcpServers": {
    "mcp-nexus": {
      "url": "https://<your-gateway-host>/<YOUR_SECRET_SLUG>/mcp"
    }
  }
}
```

### Legacy SSE Fallback
```json
{
  "mcpServers": {
    "mcp-nexus": {
      "url": "https://<your-gateway-host>/<YOUR_SECRET_SLUG>/sse"
    }
  }
}
```

---

## Example 2: Onboarding & Organizing in Chat (`connect_mcp` + `edit_mcp` + `list_mcps`)

**Connect a grouped MCP in chat (`connect_mcp`):**
```json
{
  "name": "connect_mcp",
  "arguments": {
    "alias": "gitea",
    "group": "DevTools",
    "description": "Self-hosted Gitea repository and issue tracker",
    "url": "https://mcp.example.com/gitea",
    "authHeader": "Bearer gitea_pat_xxxxxxxxx"
  }
}
```

**Re-organize an existing MCP into another group (`edit_mcp`):**
```json
{
  "name": "edit_mcp",
  "arguments": {
    "alias": "gitea",
    "group": "Work",
    "newAlias": "work-gitea"
  }
}
```

**List only servers in a specific group (`list_mcps`):**
```json
{
  "name": "list_mcps",
  "arguments": {
    "group": "Work",
    "includeSchemas": false
  }
}
```

---

## Example 3: Calling an OAuth 2.0 MCP Server Added via `/admin`

1. In `/admin`, click **+ Add MCP**, choose **OAuth 2.0**, fill in `Authorization URL`, `Token URL`, `Client ID`, `Client Secret` (optional for PKCE), copy `<origin>/api/oauth/callback` into your OAuth provider settings, and click **Authorize**.
2. Once connected (`OAuth 2.0 connected`), ask your AI agent to use it immediately via `call_tool`:
```json
{
  "name": "call_tool",
  "arguments": {
    "alias": "notion",
    "toolName": "search_pages",
    "args": { "query": "Q4 Launch Plan" }
  }
}
```
If the access token is near expiry, `mcp-nexus` automatically rotates and re-encrypts the token before forwarding the request.

---

## Example 4: Reading Offloaded Large Outputs (`read_r2_output` / `/admin`)

When `call_tool` exceeds `15,000` characters, `mcp-nexus` saves the output to `STORAGE` and returns:
- `[Output Offloaded to R2]` with `R2 Key` (e.g., `outputs/1734...-work-gitea-repo_tree-a1b2c3d4.txt`) and a `2,000`-char preview.
- AI agents inspect slices using `read_r2_output(key, offset, limit)`; operators can also inspect chunks directly inside `/admin` -> **Activity & R2 Logs**.

---

## Example 5: Cloudflare Pages Auto-Provisioned Deploy (`npm run build:pages`)

Set `CLOUDFLARE_API_TOKEN` (`D1:Edit`, `Workers R2 Storage:Edit`, `Cloudflare Pages:Edit`) and `CLOUDFLARE_ACCOUNT_ID`, then build or deploy:

```bash
CLOUDFLARE_API_TOKEN=... CLOUDFLARE_ACCOUNT_ID=... npm run deploy:pages
```

First build creates D1 (`mcp-nexus-db`), applies `schema.sql`, creates R2 (`mcp-nexus-storage`), binds `DB`/`STORAGE`, and sets missing `SECRET_SLUG`, `ENCRYPTION_KEY`, and `ALLOW_ADMIN_SETUP=true` (`secret_text` where applicable). Every rebuild reuses those resources and leaves existing credentials untouched.

---

## Official Technical References

- **Model Context Protocol (MCP) Specification:** [https://modelcontextprotocol.io/specification](https://modelcontextprotocol.io/specification)
- **MCP TypeScript SDK (`@modelcontextprotocol/sdk`):** [https://github.com/modelcontextprotocol/typescript-sdk](https://github.com/modelcontextprotocol/typescript-sdk)
- **Cloudflare Workers / Pages Functions / D1 / R2:** [https://developers.cloudflare.com/workers/](https://developers.cloudflare.com/workers/), [Pages Functions](https://developers.cloudflare.com/pages/functions/), [D1](https://developers.cloudflare.com/d1/), [R2](https://developers.cloudflare.com/r2/)
- **Hono Web Framework:** [https://hono.dev/](https://hono.dev/)
- **OAuth 2.0 PKCE (`RFC 7636`):** [https://datatracker.ietf.org/doc/html/rfc7636](https://datatracker.ietf.org/doc/html/rfc7636)
