# Transport, SSRF Protection, Multi-Auth & Storage

## Dual-Transport Auto-Detection (`src/proxy/transport.ts`)
In `"auto"` mode (default), `mcp-nexus` first attempts **Streamable HTTP** (`StreamableHTTPClientTransport`) and automatically falls back to **SSE** (`SSEClientTransport`). The resolved transport is saved in D1 `mcp_servers.transport_type` for subsequent `call_tool` invocations.

## Multi-Auth OAuth 2.0 Engine (`src/proxy/oauth.ts`)
- **`none`:** Outbound requests omit `Authorization`.
- **`bearer`:** Decrypts `encrypted_auth` in memory immediately prior to outbound connection/execution.
- **`oauth2`:**
  - **Authorization Code (`PKCE S256`):** Generates 24-byte `state` + 32-byte `codeVerifier` (`SHA-256` base64url challenge), persists state in D1 `oauth_states` (10-minute TTL, one-time consumption via `consumeOAuthState`), and encrypts resulting tokens in `mcp_servers.encrypted_oauth_tokens`.
  - **Client Credentials:** Exchanges `client_id` / `client_secret` / optional `scope` directly at `tokenUrl`.
  - **Pre-Expiry Auto-Refresh:** When an access token is missing or within **60 seconds** of expiry (`oauth_expires_at`), `resolveServerAuthHeader` automatically calls the token endpoint with `refresh_token` (or `client_credentials`), rotates & encrypts updated tokens back to D1, and forwards the fresh `Bearer` header transparently.

## SSRF & Redirect Hardening
Every remote MCP URL, OAuth `authorizationUrl` / `tokenUrl`, and HTTP `301`/`302`/`303`/`307`/`308` redirect hop is validated by `validateRemoteMcpUrl` and `createSafeFetch`:
- **Allowed protocols:** `http:` and `https:` only.
- **Blocked targets:** `localhost`, `*.localhost`, `*.local`, `0.0.0.0/8`, `10.0.0.0/8`, `100.64.0.0/10` (CGNAT), `127.0.0.0/8`, `169.254.0.0/16` (link-local / cloud metadata), `172.16.0.0/12`, `192.168.0.0/16`, `>= 224.0.0.0` (multicast/reserved), IPv6 `::1`, `::`, ULA (`fc00::/7`), link-local (`fe80::/10`), and IPv4-mapped IPv6 addresses (`::ffff:...`, decimal and hex forms).
- **Redirect guard:** Uses `redirect: "manual"`, enforces max **3** hops, cancels unread bodies, strips `Authorization` on cross-origin redirects, and cleans headers on `301`/`302`/`303` POST-to-GET transitions.

## Execution Timeouts (`src/proxy/transport.ts`, `src/proxy/oauth.ts`, `src/proxy/client.ts`)
- **Connect / handshake & OAuth token requests:** `12s`
- **`tools/list` (`discoverRemoteMcp`):** `15s`
- **`tools/call` (`executeRemoteTool`):** `25s`

## Storage (`src/storage/d1.ts`, `src/storage/r2.ts`, `server.ts`)
- **Cloudflare D1 (`env.DB`):** Stores `mcp_servers` (with groups, descriptions, `auth_type`, AES-256-GCM encrypted auth/OAuth fields, and JSON `tools_cache`), `oauth_states` (PKCE verifiers with 10-min TTL), and `execution_logs`.
- **Cloudflare R2 (`env.STORAGE`):** Offloads tool outputs `> 15,000` characters under `outputs/<timestamp>-<alias>-<tool>-<uuid8>.txt` with `customMetadata` (`alias`, `toolName`, `charLength`) and returns a `2,000`-character preview. `readR2Output` enforces a `10 MiB` (`MAX_R2_READ_BYTES`) safety limit.
- **Node.js Optional Persistence (`server.ts`):** When running on Node.js (`npm run dev` / `npm start`), setting `MCP_NEXUS_DATA_FILE=.data/mcp-nexus-state.json` (paired with a static `ENCRYPTION_KEY`) atomically persists `mcp_servers`, `execution_logs`, and in-memory R2 entries across restarts with `0600` file permissions.
