# 03 — Tech Stack and Engineering Rules

## Complete Technology Stack

| Layer | Technology | Purpose & Rationale |
| --- | --- | --- |
| **Compute & Runtime** | Cloudflare Workers (V8 Isolate, ES Modules) | Edge-deployed, serverless, Cloudflare Free Tier compatible, zero server maintenance |
| **HTTP Framework** | `hono` | Ultra-lightweight, Web-Standard router and middleware designed for Cloudflare Workers |
| **MCP Protocol SDK** | `@modelcontextprotocol/sdk` | Official MCP `McpServer`, `Client`, `WebStandardStreamableHTTPServerTransport`, `StreamableHTTPClientTransport`, and `SSEClientTransport` |
| **Runtime Validation** | `zod` | Strict schema validation for all 5 Master MCP meta-tool inputs and remote payloads |
| **Relational Database** | Cloudflare D1 (`env.DB`) | Serverless SQLite database storing `mcp_servers` (registry + cached tools) and `execution_logs` |
| **Object Storage** | Cloudflare R2 (`env.STORAGE`) | Cost-effective edge object storage for offloading large (>15,000-char) remote tool outputs |
| **Cryptography** | Web Standard `crypto.subtle` & `crypto.getRandomValues` | Native AES-256-GCM encryption/decryption for remote auth headers and constant-time comparison for `SECRET_SLUG` |
| **Language & Tooling** | TypeScript (`strict: true`), Wrangler CLI | Type-safe edge development, local emulation (`wrangler dev`), D1 migrations, and deployment (`wrangler deploy`) |

---

## Modular Codebase Layout

Every file in `src/` has a single, strict responsibility:

- `src/index.ts` — Hono HTTP entry point, `/:secret` constant-time path router (`/mcp` and `/sse`), and top-level error boundary.
- `src/server.ts` — Master MCP Server initialization and registration of the 5 meta-tools (`connect_mcp`, `list_mcps`, `call_tool`, `disconnect_mcp`, `read_r2_output`) with Zod schemas.
- `src/types.ts` — Shared TypeScript interfaces, Cloudflare `Env` bindings (`DB`, `STORAGE`, `SECRET_SLUG`, `ENCRYPTION_KEY`), and domain models.
- `src/proxy/transport.ts` — Dual-transport auto-detection (probes Streamable HTTP first, falls back to SSE).
- `src/proxy/client.ts` — Remote MCP client handshake, `tools/list` discovery, and `tools/call` execution proxy.
- `src/storage/d1.ts` — Parameterized Cloudflare D1 queries for `mcp_servers` and `execution_logs`.
- `src/storage/r2.ts` — Cloudflare R2 offloading (`put`) for >15,000-char outputs and retrieval (`get`) for `read_r2_output`.
- `src/utils/crypto.ts` — Web Crypto API AES-256-GCM encrypt/decrypt helpers and constant-time string comparison.

---

## Strict AI Agent Guardrails (DOs and DON'Ts)

### DON'Ts (Hard Prohibitions)
1. **DO NOT import Node.js built-in modules** (`fs`, `path`, `crypto`, `http`, `https`, `net`, `child_process`, `stream`, `buffer`) — use Web Standard APIs (`fetch`, `URL`, `crypto.subtle`, `TextEncoder`, `ReadableStream`) exclusively.
2. **DO NOT build any HTML, CSS, React, or web admin UIs** — `mcp-nexus` is 100% headless and API-only.
3. **DO NOT expose `/sse` or `/mcp` publicly** without validating the `/:secret` path segment against `env.SECRET_SLUG` using constant-time comparison.
4. **DO NOT store plaintext API keys, Bearer tokens, or `authHeader` values** in D1, R2, or `execution_logs`, and never echo them back in tool responses or error messages.
5. **DO NOT create monolithic files** (e.g., 1,000-line catch-all files) — strictly respect the modular separation of concerns listed above.
6. **DO NOT interpolate user input into SQL strings** — always use D1 prepared statements with `.bind(...)`.
7. **DO NOT allow unhandled exceptions to crash the Worker** when a remote MCP server times out, rejects auth, or returns malformed data.

### DOs (Mandatory Practices)
1. **DO return graceful, structured MCP errors** (`{ isError: true, content: [{ type: "text", text: "..." }] }`) whenever validation fails, an alias is missing, or a remote MCP server is unreachable or returns an error.
2. **DO validate all meta-tool inputs with Zod** before executing database, crypto, or network operations.
3. **DO generate a fresh 12-byte random IV** (`crypto.getRandomValues(new Uint8Array(12))`) for every AES-256-GCM encryption call.
4. **DO enforce the 15,000-character R2 offloading threshold** on all remote `call_tool` outputs and log every invocation in `execution_logs`.
5. **DO update `notes/`, `project/`, and `docs/`** in accordance with `AGENTS.md` whenever code, schemas, or user-facing behaviors change.
