# 01 — Mission and Overview

## Project Identity

- **Project Name:** `mcp-nexus` (Master MCP Gateway, Multi-Auth Proxy & Personal Web Control Panel)
- **Repository:** `princeraj1396/mcp-nexus`
- **Architecture Style:** Dual-Surface Gateway — Personal Web Control Panel (`/admin`) + Secret-Protected Headless MCP Protocol Endpoint (`/:secret/mcp`, `/:secret/sse`), portable across Cloudflare Workers (`src/`), Cloudflare Pages (`functions/[[path]].ts`), and Node.js (`server.ts`)
- **Primary Protocol:** Model Context Protocol (MCP) over Streamable HTTP and SSE

---

## Project Mission

To give developers and AI agents **one permanent Master MCP Gateway URL** plus a **compact, personal Web Control Panel (`/admin`)**:
- Manage and group all MCP servers (No Auth, Bearer/Header, or OAuth 2.0) visually from your browser, **or**
- Paste a new MCP URL to your AI agent in chat and let the agent itself connect, organize, edit, list, and invoke tools dynamically—with 100% bi-directional sync between panel and agent.

---

## Why This Project Exists (Problem vs. Solution)

### The Problem
1. **Manual JSON Config Sprawl:** Every AI client (Claude Desktop, Cursor, Windsurf, Cline, etc.) maintains separate local configs.
2. **Duplicated Credentials Across Devices:** Bearer tokens and OAuth secrets end up in plaintext across devices.
3. **OAuth 2.0 Onboarding in Chat:** Headless chat prompts alone cannot complete interactive OAuth 2.0 browser consent flows cleanly or organize large server catalogs visually by group.
4. **Transport Fragmentation & Context Crashes:** Remote servers mix Streamable HTTP vs. SSE and frequently return huge payloads that overflow LLM context windows.

### The Solution
Run `mcp-nexus` once (on Cloudflare Workers or Node.js):
1. **Single Permanent Endpoint (`/:secret/mcp` & `/:secret/sse`):** Headerless URL auth validated in constant time against `SECRET_SLUG`.
2. **Personal Web Control Panel (`/admin`):** Password-protected UI with first-run setup, Group sidebar (+ **Group Identity** metadata modal & context banner), Search/Auth filters, live connection testing, Add/Edit modals for all 3 auth types (with `short_id` & AI Instruction fields), **AI Instructions** editor page, OAuth 2.0 PKCE consent flow, and Tools/Execution Logs/R2 drawer.
3. **Full AI Agent Parity (6 Meta-Tools):** Agents manage servers directly via `connect_mcp`, `edit_mcp`, `list_mcps`, `call_tool`, `disconnect_mcp`, and `read_r2_output`, target servers by `alias` or 5-char `short_id`, and immediately see OAuth 2.0 servers connected through `/admin`.
4. **AI-Identity & Entry Instructions (`AIID`):** Every MCP server gets an unambiguous 5-character uppercase `short_id` (`crypto.getRandomValues`), `description`, and `ai_instruction` (`<= 2,000` chars); every group in `mcp_groups` stores its own description and AI instruction (`<= 2,000` chars); and `gateway_settings` stores a Master Gateway Entry Instruction (`<= 10,000` chars) injected into MCP `initialize.instructions` and `list_mcps`.
5. **Context-Safe R2 Offloading:** Tool responses >15,000 characters offload to R2 (`STORAGE`), returning a 2,000-char preview and object key.

---

## Supported Clients & Runtimes

- **AI Clients:** Claude Desktop, Cursor, Windsurf, Zed, Cline, Roo Code, Open-WebUI, LibreChat, n8n, LangChain, Custom MCP clients
- **Browsers (`/admin`):** Modern desktop and mobile browsers (verified `1440x900` & `390x844`)
- **Runtimes:** Cloudflare Workers (`wrangler` + D1 + R2), Cloudflare Pages (`functions/[[path]].ts` + auto-provisioning `npm run build:pages`), and Node.js (`server.ts` via `@hono/node-server` with optional `MCP_NEXUS_DATA_FILE` atomic persistence)
