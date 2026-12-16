# mcp-nexus

**Headless Master MCP Gateway & Dynamic Proxy for Cloudflare Workers**

`mcp-nexus` gives every AI agent a **single, permanent, serverless Master MCP URL**. Instead of editing JSON config files per client, duplicating API keys across devices, or crashing context windows on massive tool responses, you deploy `mcp-nexus` once on Cloudflare's free tier and let your AI agent dynamically connect, cache, authenticate, and execute unlimited remote MCP servers through natural language.

---

## Single Source of Truth (Project Documentation Index)

Read these core documents before contributing or writing code:

1. **[01 — Mission and Overview](./project/01-MISSION-AND-OVERVIEW.md)** — Project identity, mission, problem vs. solution, target users, supported clients, and when to use `mcp-nexus`.
2. **[02 — Features and Workflows](./project/02-FEATURES-AND-WORKFLOWS.md)** — End-to-end lifecycle, the 5 Master Meta-Tools, smart R2 payload offloading, and Zero-UI philosophy.
3. **[03 — Tech Stack and Rules](./project/03-TECH-STACK-AND-RULES.md)** — Complete technology stack, modular codebase layout, and strict AI agent DO/DON'T guardrails.
4. **[04 — Examples and References](./project/04-EXAMPLES-AND-REFERENCES.md)** — Client JSON configs, chat workflow examples, R2 offloading walkthrough, and official technical references.
5. **[Architecture Blueprint](./docs/ARCHITECTURE.md)** & **[Agent Engineering Rules](./AGENTS.md)** — Technical architecture diagrams, D1 schema, and mandatory coding rules.

---

## Architecture Overview

```text
AI Agent (Claude, Cursor, Windsurf, Cline, Open-WebUI, n8n, Custom)
        |
        |  HTTPS: /:secret/mcp  or  /:secret/sse
        v
+-------------------------------------------------------------+
|            Cloudflare Worker (mcp-nexus / Hono)             |
|  1. Constant-Time Secret Slug Guard (env.SECRET_SLUG)       |
|  2. Master MCP Server (5 Meta-Tools + Zod Validation)       |
|  3. Dual-Transport Proxy (Streamable HTTP -> SSE fallback)  |
+-------------------+---------------------+-------------------+
                    |                     |
         +----------+----------+          +----------> Remote MCP Servers
         v                     v                       (Unlimited, SSE or
  Cloudflare D1          Cloudflare R2                  Streamable HTTP)
  (env.DB)               (env.STORAGE)
  - mcp_servers          - Offloaded outputs
    (AES-GCM auth +        (>15,000 chars)
     cached tools)
  - execution_logs
```

---

## Key Features

- **Zero-UI Headless Gateway:** Controlled 100% via 5 Master MCP meta-tools (`connect_mcp`, `list_mcps`, `call_tool`, `disconnect_mcp`, `read_r2_output`)—no web frontend to host or secure.
- **Secret Path URL Auth:** Headerless client setup (`/:secret/mcp` and `/:secret/sse`) protected by constant-time comparison against `env.SECRET_SLUG`.
- **Dual-Transport Auto-Detection:** Probes **Streamable HTTP** first and automatically falls back to legacy **SSE**.
- **Cloudflare D1 Persistence:** Stores registered servers, cached tool schemas, and execution logs in edge SQLite across all devices and sessions.
- **Cloudflare R2 Large-Payload Offloading:** Automatically saves remote tool responses exceeding **15,000 characters** to R2 and returns a compact preview + object key for safe on-demand reading via `read_r2_output(key)`.
- **AES-256-GCM Credential Encryption:** Encrypts all remote MCP `authHeader` values at rest using Web Crypto API (`crypto.subtle`) before writing to D1.

---

## Tech Stack

- **Runtime:** Cloudflare Workers (V8 Isolate, ES Modules, Web Standard APIs only)
- **Framework & SDKs:** `hono`, `@modelcontextprotocol/sdk` (`McpServer`, `WebStandardStreamableHTTPServerTransport`), `zod`
- **Storage:** Cloudflare D1 (`DB`) & Cloudflare R2 (`STORAGE`)
- **Security:** `crypto.subtle` (AES-256-GCM + constant-time secret comparison)
- **Language & CLI:** TypeScript (strict mode), Wrangler CLI

---

## Quickstart Deployment Guide

### Prerequisites
- Node.js 20+ and npm
- Cloudflare account with Workers, D1, and R2 enabled
- Wrangler CLI authenticated (`npx wrangler login`)

### 1. Clone & Install
```bash
git clone https://dev.vib.tools/vibtools/mcp-nexus.git
cd mcp-nexus
npm install
```

### 2. Provision D1 & R2
```bash
npx wrangler d1 create mcp-nexus-db
npx wrangler r2 bucket create mcp-nexus-storage
```
Update `wrangler.toml` with the returned `database_id` (`binding = "DB"`) and bucket name (`binding = "STORAGE"`).

### 3. Apply Database Schema
```bash
npx wrangler d1 execute mcp-nexus-db --local --file=./schema.sql
npx wrangler d1 execute mcp-nexus-db --remote --file=./schema.sql
```

### 4. Set Secrets
Copy `.dev.vars.example` to `.dev.vars` for local dev, and set production secrets via Wrangler:
```bash
npx wrangler secret put SECRET_SLUG
npx wrangler secret put ENCRYPTION_KEY
```

### 5. Run Locally & Deploy
```bash
npx wrangler dev
npx wrangler deploy
```

Connect your AI client to `https://<your-worker>.workers.dev/<SECRET_SLUG>/mcp` (or `/sse`).

---

## Usage Examples

- **Connect a remote MCP:** *"Connect my Gitea MCP server as alias `gitea` at `https://mcp.example.com/gitea` with auth header `Bearer <token>`."* -> calls `connect_mcp`
- **List available MCPs & tools:** *"List all MCP servers connected to mcp-nexus."* -> calls `list_mcps`
- **Invoke a remote tool:** *"Use `gitea` to list open issues in `vibtools/mcp-nexus`."* -> calls `call_tool`
- **Read offloaded large output:** *"Read R2 key `outputs/...json` and summarize the errors."* -> calls `read_r2_output`
- **Disconnect a server:** *"Disconnect `gitea` from mcp-nexus."* -> calls `disconnect_mcp`

See **[project/04-EXAMPLES-AND-REFERENCES.md](./project/04-EXAMPLES-AND-REFERENCES.md)** for full JSON client configs and payloads.

---

## License

Licensed under the [MIT License](LICENSE).
