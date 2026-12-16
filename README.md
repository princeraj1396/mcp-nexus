# mcp-nexus

**mcp-nexus** is a headless, serverless **Master MCP (Model Context Protocol) Gateway** built for **Cloudflare Workers**.

Instead of manually editing JSON config files in every AI client each time you want to add or rotate a remote MCP server, you connect your AI agent **once** to a single `mcp-nexus` URL. From there, your agent can dynamically connect, list, invoke, and disconnect unlimited remote MCP servers on the fly.

---

## Key Features

- **Zero-UI Headless Gateway:** Managed entirely through 5 Master MCP meta-tools (`connect_mcp`, `list_mcps`, `call_tool`, `disconnect_mcp`, `read_r2_output`) directly from your AI chat.
- **Secret Path URL Auth:** Protects `/mcp` and `/sse` behind a secret URL slug (`/:secret/mcp`, `/:secret/sse`) validated in constant time against `SECRET_SLUG`.
- **Dual-Transport Auto-Detection:** Automatically probes **Streamable HTTP** first and falls back to **SSE** for legacy remote MCP servers.
- **Cloudflare D1 Persistence:** Persists registered servers, cached tool schemas, and execution logs in SQLite at the edge.
- **Cloudflare R2 Large-Payload Offloading:** Automatically offloads remote tool outputs larger than **15,000 characters** to R2 and returns a concise summary + object key so your agent's context window stays clean.
- **AES-GCM Token Encryption:** Encrypts all remote MCP `Authorization` headers at rest using Web Crypto API (`crypto.subtle`) before storing them in D1.

---

## Documentation

- [Architecture Blueprint](docs/ARCHITECTURE.md) — System diagram, meta-tool specifications, dual-transport flow, and D1 schema.
- [Agent Engineering Rules](AGENTS.md) — Runtime constraints, security rules, and coding standards for contributors and AI agents.

---

## Setup & Deployment

### Prerequisites

- Node.js 20+ and npm
- A Cloudflare account with **Workers**, **D1**, and **R2** enabled
- [Wrangler CLI](https://developers.cloudflare.com/workers/wrangler/) authenticated (`npx wrangler login`)

### 1. Clone & Install

```bash
git clone https://dev.vib.tools/vibtools/mcp-nexus.git
cd mcp-nexus
npm install
```

### 2. Create the Cloudflare D1 Database

```bash
npx wrangler d1 create mcp-nexus-db
```

Copy the returned `database_id` into `wrangler.toml` under `[[d1_databases]]` (binding name: `DB`).

### 3. Create the Cloudflare R2 Bucket

```bash
npx wrangler r2 bucket create mcp-nexus-outputs
```

Ensure the bucket name matches `[[r2_buckets]]` in `wrangler.toml` (binding name: `STORAGE`).

### 4. Apply the Database Schema

Apply `schema.sql` to both local and remote D1 databases:

```bash
# Local development database
npx wrangler d1 execute mcp-nexus-db --local --file=./schema.sql

# Production remote database
npx wrangler d1 execute mcp-nexus-db --remote --file=./schema.sql
```

### 5. Configure Secrets

For **local development**, copy `.dev.vars.example` to `.dev.vars` and fill in strong random values:

```bash
cp .dev.vars.example .dev.vars
```

Generate strong values (example using OpenSSL):

```bash
# Random URL secret slug
openssl rand -hex 24

# 32-byte Base64 AES-256-GCM encryption key
openssl rand -base64 32
```

For **production**, upload both secrets via Wrangler:

```bash
npx wrangler secret put SECRET_SLUG
npx wrangler secret put ENCRYPTION_KEY
```

### 6. Run Locally & Deploy

```bash
# Start local Cloudflare Worker
npx wrangler dev

# Deploy to Cloudflare Workers
npx wrangler deploy
```

Once deployed, point your MCP-compatible AI client to:

- **Streamable HTTP:** `https://<your-worker>.<your-subdomain>.workers.dev/<SECRET_SLUG>/mcp`
- **SSE:** `https://<your-worker>.<your-subdomain>.workers.dev/<SECRET_SLUG>/sse`

---

## Example Usage Prompts

Once your AI agent is connected to `mcp-nexus`, manage remote MCP servers conversationally:

### Connect a Remote MCP Server
> "Connect my Gitea MCP server using alias `gitea` at `https://mcp.example.com/gitea` with auth header `Bearer <my-token>`."

The agent invokes `connect_mcp(alias, url, authHeader)`, auto-detects the transport, encrypts the token, caches the tools in D1, and reports the available tools.

### List Connected Servers & Tools
> "List all MCP servers currently connected to mcp-nexus and show what tools each one provides."

The agent invokes `list_mcps()` and returns all registered aliases, transport types, and cached tool schemas.

### Execute a Remote Tool
> "Use the `gitea` MCP to list open issues in `vibtools/mcp-nexus`."

The agent invokes `call_tool("gitea", "list_issues", { owner: "vibtools", repo: "mcp-nexus", state: "open" })`.

### Inspect an Offloaded Large Output
> "That tool response was offloaded to R2 under key `outputs/2026-12-17-gitea-get_file-abc123.txt`. Read it for me and summarize the errors."

The agent invokes `read_r2_output("outputs/2026-12-17-gitea-get_file-abc123.txt")`.

### Disconnect a Server
> "Disconnect the `gitea` MCP server from mcp-nexus."

The agent invokes `disconnect_mcp("gitea")`, removing its record and encrypted credentials from D1.

---

## License

Licensed under the [MIT License](LICENSE).
