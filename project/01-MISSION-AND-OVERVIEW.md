# 01 — Mission and Overview

## Project Identity

- **Project Name:** `mcp-nexus` (Headless Master MCP Gateway & Dynamic Proxy)
- **Repository:** `vibtools/mcp-nexus`
- **Architecture Style:** Serverless, Zero-UI, API-only Cloudflare Worker
- **Primary Protocol:** Model Context Protocol (MCP) over Streamable HTTP and SSE

---

## Project Mission

To liberate AI agents and developers from static, fragmented MCP configurations by providing a single, serverless, zero-maintenance **Master MCP URL** that can dynamically connect, authenticate, cache, and execute any remote MCP server on the fly via natural language.

---

## Why This Project Is Being Built (Problem vs. Solution)

### The Problem
Using multiple remote MCP servers today introduces significant operational friction:
1. **Manual JSON Config Sprawl:** Every AI client (Claude Desktop, Cursor, Windsurf, Cline, etc.) maintains its own local configuration file. Adding, editing, or removing a server requires manual JSON editing and restarting the client.
2. **Duplicated Credentials Across Devices:** Bearer tokens and API keys get copied into plaintext config files across laptops, desktops, and workspaces—making rotation painful and error-prone.
3. **Transport Fragmentation:** Some remote MCP servers speak modern **Streamable HTTP**, while others still use legacy **HTTP + SSE**, forcing users to figure out transport quirks manually.
4. **Context-Window Crashes:** Remote tools frequently return massive JSON dumps, full logs, or large documents that overflow an LLM's context window and degrade or crash the conversation.

### The Solution
Deploy `mcp-nexus` **once** on Cloudflare's free tier (Workers + D1 + R2):
1. **Single Permanent Endpoint:** Connect one secret-protected URL (`https://<worker>.workers.dev/<SECRET_SLUG>/mcp` or `/sse`) to every AI client you use.
2. **Agent as Orchestrator:** From that moment on, the AI agent itself manages your MCP ecosystem—accepting remote MCP URLs and optional auth headers directly in chat prompts and persisting them in Cloudflare D1 (`env.DB`) with AES-256-GCM encryption.
3. **Automatic Transport Detection:** `mcp-nexus` probes Streamable HTTP first and automatically falls back to SSE.
4. **Context-Safe Offloading:** Any tool response exceeding 15,000 characters is automatically offloaded to Cloudflare R2 (`env.STORAGE`), returning a compact preview and an R2 object key for on-demand inspection.

---

## Who Can Use It (Target Users)

- **Solo Developers & AI Power Users:** Running multiple coding, research, and productivity agents across machines who want one synced MCP gateway.
- **Automation & Workflow Engineers:** Integrating external SaaS and internal APIs into agent pipelines without maintaining brittle per-client config files.
- **Cybersecurity Researchers & Testers:** Needing an isolated, inspectable, auditable proxy layer (with D1 execution logs) for interacting with remote MCP tools.
- **Small Engineering Teams:** Sharing a centralized, encrypted remote MCP tool gateway backed by Cloudflare D1 and R2.

---

## Where It Will Be Used (Supported Clients & Environments)

Any MCP-compatible client supporting **Streamable HTTP** or **SSE** transports can connect directly to `mcp-nexus`:

- **Desktop AI Clients:** Claude Desktop, Cursor, Windsurf, Zed
- **IDE Extensions:** Cline, Roo Code, Continue
- **Self-Hosted & Web Agent UIs:** Open-WebUI, LibreChat, AnythingLLM
- **Workflow & Custom Frameworks:** n8n MCP nodes, LangChain, LlamaIndex, and custom Python/TypeScript AI agents supporting SSE or Streamable HTTP MCP transports

---

## When To Use It

Use `mcp-nexus` whenever you need:
- **Instant Runtime Onboarding:** Connect a new remote MCP server mid-conversation without touching local JSON files or restarting an IDE.
- **Cross-Device Sync:** Keep all connected remote MCP servers, cached tool schemas, and encrypted credentials synced in one serverless Cloudflare D1 database across every agent and device.
- **Large-Payload Protection:** Call remote tools that return large JSON/text outputs safely by offloading >15,000-character responses to Cloudflare R2 instead of flooding the LLM context window.
- **Zero-Maintenance Hosting:** Run a personal or small-team MCP proxy on Cloudflare's edge with zero VPS management and no web dashboard to maintain.
