# mcp-nexus Architecture Blueprint

`mcp-nexus` is a headless, serverless **Master MCP (Model Context Protocol) Gateway** running on **Cloudflare Workers**. Instead of configuring dozens of remote MCP servers individually inside every AI client, an AI agent connects to a single secret-protected `mcp-nexus` URL and dynamically registers, discovers, invokes, and manages any number of remote MCP servers through five meta-tools.

---

## 1. System Overview

```text
+-------------------------------------------------------------------------+
|                        AI Agent / MCP Client                            |
|            (Claude, Cursor, Windsurf, Gemini, Custom Agent)             |
+------------------------------------+------------------------------------+
                                     |
                                     | HTTPS
                                     | /:secret/mcp  (Streamable HTTP)
                                     | /:secret/sse  (SSE Transport)
                                     v
+-------------------------------------------------------------------------+
|                    Cloudflare Worker (mcp-nexus)                        |
|                                                                         |
|  +-------------------------------------------------------------------+  |
|  |  src/index.ts — Hono Router & Constant-Time Secret Path Guard     |  |
|  +---------------------------------+---------------------------------+  |
|                                    v                                    |
|  +-------------------------------------------------------------------+  |
|  |  src/server.ts — Master MCP Server (5 Meta-Tools + Zod Validation)|  |
|  +-----------+-------------------------------------------+-----------+  |
|              |                                           |              |
|              v                                           v              |
|  +-----------------------+                   +-----------------------+  |
|  |  Storage & Crypto     |                   |  Remote Proxy Layer   |  |
|  |  - src/storage/d1.ts  |                   |  - proxy/transport.ts |  |
|  |  - src/storage/r2.ts  |                   |  - proxy/client.ts    |  |
|  |  - src/utils/crypto.ts|                   |  (Streamable -> SSE)  |  |
|  +-----+-----------+-----+                   +-----+-----------+-----+  |
+--------|-----------|-------------------------------|-----------|--------+
         |           |                               |           |
         v           v                               v           v
+-------------+ +---------------+          +---------------+ +---------------+
| Cloudflare  | | Cloudflare R2 |          | Remote MCP #1 | | Remote MCP #N |
| D1 (env.DB) | | (env.STORAGE) |          | (Streamable   | | (Legacy SSE   |
|             | |               |          |  HTTP)        | |  Transport)   |
| - mcp_servers | - Large tool  |          +---------------+ +---------------+
| - execution_  |   outputs     |
|   logs        |   (>15k chars)|
+-------------+ +---------------+
```

### Request Lifecycle
1. An AI agent connects to `https://<worker-domain>/<SECRET_SLUG>/mcp` or `https://<worker-domain>/<SECRET_SLUG>/sse`.
2. `src/index.ts` extracts `:secret` and validates it against `env.SECRET_SLUG` using constant-time comparison. Invalid slugs are rejected immediately without revealing internal routes.
3. Valid requests are routed into the Master MCP Server (`src/server.ts`), which exposes only the **5 Master Meta-Tools**.
4. When a meta-tool runs, `mcp-nexus` coordinates with D1 (`env.DB`), R2 (`env.STORAGE`), Web Crypto (`src/utils/crypto.ts`), and the remote MCP proxy (`src/proxy/`).

---

## 2. Master Meta-Tools Specification

All tool inputs are validated with **Zod**. All tool errors return structured MCP error payloads (`isError: true`) rather than throwing unhandled exceptions.

### 1) `connect_mcp(alias, url, authHeader?)`
Registers or updates a remote MCP server, auto-detects its transport, fetches its tool catalog, and caches everything in D1.

- **Parameters:**
  - `alias` (`string`, required): Unique short identifier (e.g., `github`, `linear`, `gitea`), validated against a slug pattern (`^[a-zA-Z0-9_-]{1,64}$`).
  - `url` (`string`, required): Remote MCP server endpoint URL (`https://...` or `http://...`).
  - `authHeader` (`string`, optional): Raw authorization header value (e.g., `Bearer ghp_xxx` or `Basic ...`).
- **Behavior:**
  1. Runs dual-transport auto-detection (`src/proxy/transport.ts`) against `url` (passing `authHeader` if provided).
  2. Performs MCP `initialize` + `tools/list` via `src/proxy/client.ts`.
  3. If `authHeader` is provided, encrypts it with AES-GCM using `env.ENCRYPTION_KEY` (`src/utils/crypto.ts`).
  4. Upserts the server record (`alias`, `url`, `transport_type`, `encrypted_auth`, `tools_cache`, `status`, timestamps) in D1 `mcp_servers`.
- **Returns:** Registered `alias`, detected `transport`, tool count, and a concise list of discovered tool names and descriptions. Never echoes `authHeader`.

### 2) `list_mcps()`
Returns all registered remote MCP servers and their cached tool catalogs from D1.

- **Parameters:** None.
- **Behavior:**
  1. Queries all rows from D1 `mcp_servers`.
  2. Strips encrypted credentials and exposes only a boolean `hasAuth` indicator.
- **Returns:** List of servers with `alias`, `url`, `transport`, `hasAuth`, `updatedAt`, and cached tool definitions (name, description, input schema).

### 3) `call_tool(alias, toolName, args?)`
Proxies a tool execution request to a registered remote MCP server, logs execution telemetry to D1, and offloads oversized responses to R2.

- **Parameters:**
  - `alias` (`string`, required): Registered server alias.
  - `toolName` (`string`, required): Name of the tool on the remote MCP server.
  - `args` (`Record<string, unknown>`, optional): JSON arguments object passed to the remote tool (defaults to `{}`).
- **Behavior:**
  1. Looks up `alias` in D1 `mcp_servers`. If missing, returns a structured MCP error.
  2. Decrypts `encrypted_auth` in memory if present.
  3. Connects to the remote MCP using the stored `transport_type` (re-probing if necessary) and invokes `tools/call`.
  4. Serializes the remote tool output and checks its length:
     - **<= 15,000 characters:** Returns the output directly.
     - **> 15,000 characters:** Stores the full payload in Cloudflare R2 (`env.STORAGE`) under a unique key, and returns a concise truncated preview + total character count + exact R2 `key` with a hint to call `read_r2_output(key)`.
  5. Writes an audit entry to D1 `execution_logs` (alias, tool name, status, duration in ms, R2 key if offloaded, sanitized error message if failed).
- **Returns:** Tool execution result (inline or offloaded summary + R2 key).

### 4) `disconnect_mcp(alias)`
Removes a remote MCP server, its encrypted credentials, and its cached tool schemas from D1.

- **Parameters:**
  - `alias` (`string`, required): Alias of the server to remove.
- **Behavior:**
  1. Deletes the matching row from D1 `mcp_servers`.
  2. If no row matched, returns a structured MCP error indicating the alias was not found.
- **Returns:** Confirmation that `alias` has been disconnected and removed.

### 5) `read_r2_output(key)`
Retrieves a previously offloaded large tool output stored in Cloudflare R2.

- **Parameters:**
  - `key` (`string`, required): Exact R2 object key returned by `call_tool`.
  - Optional pagination/slicing fields (e.g., `offset`, `limit`) may be supported in implementation to inspect very large payloads in chunks while keeping `key` as the sole required parameter.
- **Behavior:**
  1. Validates `key` (preventing empty or malformed keys).
  2. Fetches the object from `env.STORAGE.get(key)`.
  3. If missing, returns a structured MCP error.
- **Returns:** Stored payload content (or requested slice) along with byte/character metadata.

---

## 3. Dual-Transport Auto-Detection Flow

Remote MCP servers may implement either the newer **Streamable HTTP** transport or the legacy **HTTP + SSE** transport. `src/proxy/transport.ts` resolves this automatically without manual user configuration:

```text
connect_mcp(alias, url, authHeader?)
        |
        v
[1] Probe Streamable HTTP
    POST <url>
    Headers:
      Content-Type: application/json
      Accept: application/json, text/event-stream
      (Authorization: <authHeader>, if provided)
    Body: MCP JSON-RPC "initialize" request
        |
        +---> HTTP 2xx with valid JSON-RPC or SSE event-stream response
        |         |
        |         v
        |     Select transport = "streamable-http"
        |     (capture Mcp-Session-Id header if returned)
        |
        +---> HTTP 404 / 405 / 406, non-JSON-RPC, or Streamable handshake error
                  |
                  v
              [2] Fallback: Probe Legacy SSE Transport
                  GET <url>
                  Headers:
                    Accept: text/event-stream
                    (Authorization: <authHeader>, if provided)
                  Read initial "endpoint" SSE event -> resolve POST message URL
                  Send MCP JSON-RPC "initialize" to discovered endpoint
                  |
                  +---> Handshake succeeds
                  |         |
                  |         v
                  |     Select transport = "sse"
                  |
                  +---> Handshake fails
                            |
                            v
                        Return structured MCP connection error
                        (include HTTP status / reason, never auth secrets)
```

Once detected, the transport mode (`streamable-http` or `sse`) is persisted in D1 `mcp_servers.transport_type` so `call_tool` uses the right protocol immediately without re-probing on every call.

---

## 4. Cloudflare D1 Database Schema Overview

Defined in `schema.sql` and accessed exclusively via `src/storage/d1.ts`.

### Table: `mcp_servers`
Stores registered remote MCP servers, encrypted credentials, and cached tool schemas.

| Column | Type | Constraints | Description |
| --- | --- | --- | --- |
| `id` | `INTEGER` | `PRIMARY KEY AUTOINCREMENT` | Auto-increment row ID |
| `alias` | `TEXT` | `UNIQUE NOT NULL` | Unique human-readable server alias (e.g., `gitea`, `github`) |
| `url` | `TEXT` | `NOT NULL` | Remote MCP endpoint URL |
| `transport_type` | `TEXT` | `NOT NULL DEFAULT 'auto'` | Detected transport: `'streamable-http'`, `'sse'`, or `'auto'` |
| `encrypted_auth` | `TEXT` | `NULL` | Base64-encoded AES-GCM payload (`<base64_iv>:<base64_ciphertext>`) or `NULL` if unauthenticated |
| `tools_cache` | `TEXT` | `NOT NULL DEFAULT '[]'` | JSON-serialized array of cached MCP tool schemas |
| `status` | `TEXT` | `NOT NULL DEFAULT 'active'` | Server lifecycle state (`'active'`) |
| `created_at` | `TEXT` | `NOT NULL DEFAULT (datetime('now'))` | SQLite UTC creation timestamp |
| `updated_at` | `TEXT` | `NOT NULL DEFAULT (datetime('now'))` | SQLite UTC last update timestamp |

### Table: `execution_logs`
Records every `call_tool` execution for observability, debugging, and R2 traceability.

| Column | Type | Constraints | Description |
| --- | --- | --- | --- |
| `id` | `INTEGER` | `PRIMARY KEY AUTOINCREMENT` | Sequential log entry ID |
| `alias` | `TEXT` | `NOT NULL` | Target MCP server alias |
| `tool_name` | `TEXT` | `NOT NULL` | Executed remote tool name |
| `status` | `TEXT` | `NOT NULL` | Execution outcome: `'success'` or `'error'` |
| `duration_ms` | `INTEGER` | `NULL` | End-to-end execution latency in milliseconds |
| `r2_output_key` | `TEXT` | `NULL` | R2 object key when output exceeded 15,000 chars, else `NULL` |
| `error_message` | `TEXT` | `NULL` | Sanitized error description on failure, else `NULL` |
| `created_at` | `TEXT` | `NOT NULL DEFAULT (datetime('now'))` | SQLite UTC execution timestamp |

---

## 5. Security & Large-Payload Design

- **Secret URL Routing:** Every MCP route lives under `/:secret/*`. Constant-time comparison against `env.SECRET_SLUG` prevents unauthorized discovery or brute-force timing attacks without requiring OAuth UI flows.
- **AES-GCM Credential Encryption:** `env.ENCRYPTION_KEY` derives a 256-bit AES-GCM `CryptoKey` via `SHA-256` and `crypto.subtle.importKey`. Each encryption generates a fresh 96-bit (12-byte) IV stored as `<base64_iv>:<base64_ciphertext>` in `mcp_servers.encrypted_auth`.
- **R2 Offloading Threshold (15,000 chars):** Prevents massive remote tool responses (e.g., full repo trees, large logs, raw HTML dumps) from overflowing an AI agent's context window while keeping the complete output accessible on demand through `read_r2_output(key)`.
