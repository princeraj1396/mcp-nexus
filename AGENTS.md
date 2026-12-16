# AGENTS.md — Engineering Rules for `mcp-nexus`

This document defines mandatory engineering, security, storage, and code-style rules for all AI coding agents and contributors working on **mcp-nexus** (Headless Master MCP Gateway for Cloudflare Workers).

---

## 1. Runtime & Platform Constraints

- **Target Runtime:** Cloudflare Workers (ES Modules format only).
- **Zero Node.js Built-ins:** Never import or rely on Node.js core modules (`fs`, `net`, `http`, `https`, `crypto`, `path`, `child_process`, `stream`, `buffer`, etc.) or `nodejs_compat` workarounds.
- **Web Standard APIs Only:** Use standard Web APIs (`fetch`, `Request`, `Response`, `Headers`, `URL`, `TextEncoder`, `TextDecoder`, `ReadableStream`, `TransformStream`, `crypto.subtle`, `crypto.getRandomValues`).
- **Stateless Worker Execution:** Do not rely on in-memory globals for cross-request persistence; persist all durable state in Cloudflare D1 (`env.DB`) and Cloudflare R2 (`env.STORAGE`).

---

## 2. Security Rules (Non-Negotiable)

### Security Rule 1 — Constant-Time Secret Path Authentication
- Never expose `/sse`, `/mcp`, or any MCP protocol endpoint publicly without validating the `/:secret` path segment against `env.SECRET_SLUG`.
- Validation **must** use a constant-time comparison (e.g., byte-wise XOR accumulator over UTF-8 encoded buffers or `crypto.subtle.timingSafeEqual` with length normalization) to prevent timing side-channel attacks.
- Reject missing, empty, or invalid `/:secret` requests immediately with `404 Not Found` (or `401`/`403` without leaking whether a route exists) and never reveal `env.SECRET_SLUG` in logs or error responses.

### Security Rule 2 — Encrypted Remote Credentials at Rest
- Never store remote MCP `auth_header` values (Bearer tokens, API keys, Basic auth headers, etc.) in plaintext in D1, R2, or logs.
- Always encrypt `auth_header` before writing to D1 and decrypt only in memory immediately prior to an outbound remote MCP request using **AES-GCM** in `src/utils/crypto.ts` backed by `crypto.subtle` and `env.ENCRYPTION_KEY`.
- Generate a fresh cryptographically random 12-byte IV (`crypto.getRandomValues(new Uint8Array(12))`) for every encryption operation; never reuse an IV with the same key.
- Never return decrypted `auth_header` values in `list_mcps()`, `execution_logs`, or error messages.

---

## 3. Storage & Payload Offloading Rules

- **Cloudflare D1 (`env.DB`)**:
  - Store the remote MCP server registry (`mcp_servers`), including alias, URL, detected transport type, encrypted `auth_header`, and cached tool schemas (JSON).
  - Store execution audit records (`execution_logs`), including alias, tool name, status, duration, error summary (sanitized), and R2 key if offloaded.
  - Always use parameterized prepared statements (`env.DB.prepare(...).bind(...)`) — never interpolate user input into SQL strings.
- **Cloudflare R2 (`env.STORAGE`)**:
  - Before returning any remote tool response to the caller, check its serialized character length.
  - If the output exceeds **15,000 characters**, write the full raw output to `env.STORAGE` under a deterministic, collision-resistant object key (e.g., `outputs/<timestamp>-<alias>-<toolName>-<uuid>.txt` or `.json`).
  - Return a concise preview/summary along with the exact R2 object key and instructions to inspect it via `read_r2_output(key)`.

---

## 4. Architecture & Modularity

Respect the repository's separation of concerns:

| File | Responsibility |
| --- | --- |
| `src/index.ts` | Hono HTTP entry point, secret path router (`/:secret/mcp`, `/:secret/sse`), and top-level error boundary |
| `src/server.ts` | Master MCP Server setup and registration of the 5 meta-tools (`connect_mcp`, `list_mcps`, `call_tool`, `disconnect_mcp`, `read_r2_output`) |
| `src/types.ts` | Shared TypeScript interfaces, Cloudflare `Env` bindings, and domain types |
| `src/proxy/transport.ts` | Dual-transport auto-detection (Streamable HTTP first, SSE fallback) |
| `src/proxy/client.ts` | Remote MCP client connection, tool discovery, and remote tool invocation |
| `src/storage/d1.ts` | All D1 SQL queries for `mcp_servers` and `execution_logs` |
| `src/storage/r2.ts` | R2 payload offloading (`put`) and retrieval (`get`) helpers |
| `src/utils/crypto.ts` | Web Crypto API AES-GCM encrypt/decrypt and constant-time comparison helpers |

Do not leak SQL queries into `src/server.ts`, HTTP routing into `src/proxy/`, or crypto primitives outside `src/utils/crypto.ts`.

---

## 5. Code Style, Validation & Error Handling

- **Strict TypeScript:** Keep `"strict": true`, no implicit `any`, and explicit return types on exported functions. Avoid `as any` and non-null assertions (`!`) unless guarded.
- **Zod Input Validation:** Validate all 5 Master MCP meta-tool inputs with Zod schemas before execution. Reject malformed URLs, invalid aliases, or missing required fields cleanly.
- **Structured MCP Error Handling:** Never allow remote server failures, network timeouts, invalid JSON, or missing aliases to crash the Cloudflare Worker. Catch errors at tool boundaries and return structured MCP error responses (`isError: true` with a clear, actionable, secret-free message).
- **Secrets Hygiene:** Never commit `.dev.vars`, real tokens, or D1 database IDs containing sensitive data. Keep `.dev.vars.example` up to date whenever new environment bindings are introduced.
