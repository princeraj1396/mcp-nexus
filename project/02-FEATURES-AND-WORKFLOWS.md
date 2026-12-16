# 02 — Features and Workflows

## End-to-End Lifecycle (How It Works)

1. **One-Time Cloud Setup**
   Deploy `mcp-nexus` to Cloudflare Workers with:
   - Cloudflare D1 binding (`DB`) initialized with `schema.sql`
   - Cloudflare R2 binding (`STORAGE`) for large payload offloading
   - Wrangler secrets `SECRET_SLUG` (URL path authentication) and `ENCRYPTION_KEY` (AES-256-GCM key for remote credentials)

2. **One-Time Agent Connection**
   Add the single headerless secret URL to any MCP-compatible AI client:
   - Streamable HTTP: `https://<worker>.workers.dev/<SECRET_SLUG>/mcp`
   - SSE: `https://<worker>.workers.dev/<SECRET_SLUG>/sse`

   No custom HTTP auth headers are required on the client side—the secret path segment acts as the gateway access credential and is validated in constant time on every request.

3. **Dynamic Runtime Onboarding**
   In any chat session, paste a remote MCP URL (and optional `Authorization` header such as a Bearer token or API key). The AI agent calls `connect_mcp`:
   - `mcp-nexus` auto-detects whether the remote server uses **Streamable HTTP** or **SSE**.
   - Performs the MCP `initialize` handshake and calls `tools/list`.
   - Encrypts `authHeader` using AES-256-GCM (`crypto.subtle`) with `env.ENCRYPTION_KEY`.
   - Upserts the server metadata, encrypted auth header, and cached tool schemas into D1 (`mcp_servers`).
   - Returns the discovered tools so the agent can use them immediately.

4. **Persistent Multi-Session Execution**
   In future chats—or from a completely different AI client connected to the same `mcp-nexus` URL—the agent calls `list_mcps()` to inspect all registered servers and cached tool schemas, then invokes `call_tool(alias, toolName, args?)` directly without ever asking for the remote URL or credentials again.

---

## Complete Feature Breakdown

### The 5 Core Master Meta-Tools

`mcp-nexus` intentionally exposes **only 5 meta-tools** to the connected AI agent, keeping the agent's top-level tool context compact even when dozens of remote MCP servers are registered:

#### 1. `connect_mcp(alias, url, authHeader?, transport?, clearAuth?)`
- **Purpose:** Register or update a remote MCP server at runtime.
- **Inputs (Zod-validated):**
  - `alias` (`string`, required): Unique short identifier (e.g., `gitea`, `github`, `linear`).
  - `url` (`string`, required): Remote MCP endpoint URL.
  - `authHeader` (`string`, optional): Authorization header value (e.g., `Bearer <token>`).
  - `transport` (`"auto" | "streamable-http" | "sse"`, optional): Defaults to `"auto"`.
  - `clearAuth` (`boolean`, optional): Defaults to `false`. When `authHeader` is omitted and `clearAuth` is `false`, existing encrypted credentials for that alias are preserved and reused on reconnect; set `clearAuth: true` to explicitly clear stored credentials.
- **Behavior:**
  - Auto-detects remote transport (tries Streamable HTTP first, falls back to SSE).
  - Performs MCP handshake and retrieves `tools/list`.
  - Encrypts `authHeader` via AES-256-GCM before persisting (or preserves existing `encrypted_auth` on reconnect unless `clearAuth: true`).
  - Upserts server metadata, detected `transport_type`, `encrypted_auth`, and cached `tools_cache` into D1 (`mcp_servers`).
- **Output:** Connection confirmation, detected transport type, and discovered tool catalog (never echoes `authHeader`; all error outputs are secret-redacted).

#### 2. `list_mcps(alias?, includeSchemas?)`
- **Purpose:** Discover currently registered remote MCP servers and their available tools without overflowing context windows.
- **Inputs (Zod-validated, all optional):**
  - `alias` (`string`, optional): Filter results to a single connected server alias; returns an `isError: true` message if not found.
  - `includeSchemas` (`boolean`, optional): Defaults to `true`. Set to `false` for a compact overview (tool names and descriptions only, omitting full JSON `inputSchema`).
- **Behavior:**
  - Queries D1 `mcp_servers` (projecting `has_auth` only; never selects `encrypted_auth`).
  - Redacts credentials completely (exposes only a boolean `hasAuth` flag).
- **Output:** Registered MCP alias(es), URLs, detected transports, connection metadata, and cached tool names, descriptions, and (when `includeSchemas` is `true`) JSON input schemas so the LLM knows exactly how to invoke `call_tool`.

#### 3. `call_tool(alias, toolName, args?)`
- **Purpose:** Proxy a tool invocation to a registered remote MCP server.
- **Inputs (Zod-validated):**
  - `alias` (`string`, required): Registered server alias.
  - `toolName` (`string`, required): Target tool name on that remote MCP server.
  - `args` (`Record<string, unknown>`, optional): Tool arguments object (defaults to `{}`).
- **Behavior:**
  - Loads server config from D1 `mcp_servers`.
  - Decrypts `encrypted_auth` in memory for the outbound request only.
  - Proxies `tools/call` to the remote MCP server using its recorded transport.
  - Logs execution metadata (alias, tool name, status, duration in ms, optional R2 key, sanitized error message) into D1 `execution_logs`.
  - Checks serialized output length and offloads to R2 if >15,000 characters.
- **Output:** Remote tool result (inline if <=15,000 chars, or concise preview + R2 key if offloaded).

#### 4. `disconnect_mcp(alias)`
- **Purpose:** Remove a registered remote MCP server.
- **Inputs (Zod-validated):**
  - `alias` (`string`, required): Server alias to remove.
- **Behavior:**
  - Deletes the server row, its encrypted auth header, and its cached tool schemas from D1 `mcp_servers`.
- **Output:** Confirmation of removal, or a structured MCP error if the alias does not exist.

#### 5. `read_r2_output(key)`
- **Purpose:** Inspect oversized remote tool outputs that were automatically offloaded to Cloudflare R2.
- **Inputs (Zod-validated):**
  - `key` (`string`, required): Exact R2 object key returned by `call_tool`.
  - Optional pagination/chunking parameters (e.g., `offset`, `limit`) to read large files in safe slices without overflowing context.
- **Behavior:**
  - Fetches the stored object from `env.STORAGE` (Cloudflare R2).
- **Output:** Requested content chunk along with total size / remaining offset metadata.

---

## Smart Payload Offloading (Cloudflare R2 Protection)

- **Threshold:** `15,000` characters.
- **When Triggered:** Whenever the serialized response from a remote `call_tool` execution exceeds 15,000 characters:
  1. `mcp-nexus` saves the complete raw response to Cloudflare R2 (`env.STORAGE`) under a unique key such as `outputs/<timestamp>-<alias>-<tool>.json` (or `.txt`).
  2. The R2 key is recorded in D1 `execution_logs.r2_output_key`.
  3. Instead of flooding the LLM context window, `call_tool` returns:
     - A compact preview of the beginning of the response
     - Total character/byte size
     - The exact R2 object `key`
     - Explicit instructions to call `read_r2_output(key)` to inspect specific slices or full content on demand

---

## Zero-UI Headless Philosophy

`mcp-nexus` is **strictly headless and API-only**—there is **no** HTML, CSS, React, or web admin dashboard built into the Worker.

- **Why:**
  - **Minimal Attack Surface:** No frontend routes, sessions, cookies, or static assets to harden.
  - **Maximum Speed & Simplicity:** Ultra-fast cold starts and tiny bundle size on Cloudflare Workers Free Tier.
  - **Built-In Admin Viewer:** Cloudflare Dashboard's native **D1 Studio** and **R2 Object Explorer** already provide full visibility into `mcp_servers`, `execution_logs`, and offloaded payloads whenever human inspection is needed.
