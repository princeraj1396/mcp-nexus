# Transport, SSRF Protection, Multi-Auth & Storage

## Dual-Transport Auto-Detection & Resilient Retries (`src/proxy/transport.ts`, `src/proxy/client.ts`)
- **Transport Resolution:** In `"auto"` mode (default), `mcp-nexus` first attempts **Streamable HTTP** (`StreamableHTTPClientTransport`) and falls back to **SSE** (`SSEClientTransport`). The resolved transport is saved in D1 `mcp_servers.transport_type`. When Streamable HTTP explicitly fails with HTTP `401` (`Unauthorized`/`invalid_token`) or `429` (`rate limited`), `connectWithDualTransport` skips redundant SSE fallback to preserve upstream quotas and immediately propagate actionable status errors.
- **Upstream `429` & `5xx` Classification:** `createSafeFetch` intercepts HTTP `429` (parsing numeric seconds or HTTP-date `Retry-After`, clamped safely between `1s` and `3600s`) and transient `502`/`503`/`504` responses, cancelling unread bodies and throwing clear diagnostics (`Remote MCP rate limited (HTTP 429 Too Many Requests). Retry after ~Ns.` / `Remote MCP upstream unavailable (HTTP 503 Service Unavailable).`).
- **Idempotent Discovery Retry vs. Mutating Call Safety:** Read-only tool discovery (`discoverRemoteMcp`, `tools/list`) retries **once** after a `250ms` delay on transient `502`/`503`/`504` or network errors (never on `400`/`401`/`403`/`404`/`429` or SSRF blocks). Mutating `executeRemoteTool` (`tools/call`) **never** auto-retries generic `5xx` or network timeouts so side-effecting tool calls are never duplicated.

## Multi-Auth OAuth 2.0 Engine (`src/proxy/oauth.ts`, `src/proxy/client.ts`)
- **`none`:** Outbound requests omit `Authorization`.
- **`bearer`:** Decrypts `encrypted_auth` in memory immediately prior to outbound connection/execution.
- **`oauth2`:**
  - **Authorization Code (`PKCE S256`):** Generates 24-byte `state` + 32-byte `codeVerifier` (`SHA-256` base64url challenge), persists state in D1 `oauth_states` (10-minute TTL, one-time consumption via `consumeOAuthState`), and encrypts resulting tokens in `mcp_servers.encrypted_oauth_tokens`.
  - **Client Credentials:** Exchanges `client_id` / `client_secret` / optional `scope` directly at `tokenUrl`.
  - **Pre-Expiry Single-Flight Refresh & Rotation Race Recovery:** When an access token is missing or within **60 seconds** of expiry (`oauth_expires_at`), `resolveServerAuthHeader` deduplicates concurrent refreshes per alias & encrypted bundle snapshot via `inFlightOAuthRefreshes`. If an external edge isolate already rotated the token in D1 moments earlier and caused a local `invalid_grant` race error, `tryReadRotatedBundleFromD1` re-reads and decrypts the newer valid D1 bundle seamlessly.
  - **1-Time `401 Unauthorized` Forced Refresh Retry:** Both `discoverRemoteMcpForRecord` and `executeRemoteToolForRecord` (used by `call_tool` and admin test routes) automatically invoke `resolveServerAuthHeader({ ..., forceRefresh: true })` **once** and retry if an upstream OAuth provider revokes or invalidates a non-expired access token early with HTTP `401`.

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
- **Cloudflare D1 (`env.DB`):** Stores `mcp_servers` (with groups, descriptions, `auth_type`, AES-256-GCM encrypted auth/OAuth fields, and JSON `tools_cache`), `oauth_states` (PKCE verifiers with 10-min TTL), `execution_logs` (including optional `agent_name` attribution, with transparent fallback to legacy 6-column/8-column SQL on un-migrated databases until `cf-auto-setup.mjs` upgrades the table), and `admin_config`.
- **Cloudflare R2 (`env.STORAGE`):** Offloads tool outputs `> 15,000` characters under `outputs/<timestamp>-<alias>-<tool>-<uuid8>.txt` with `customMetadata` (`alias`, `toolName`, `charLength`) and returns a `2,000`-character preview. `readR2Output` enforces a `10 MiB` (`MAX_R2_READ_BYTES`) safety limit.
- **Node.js Optional Persistence (`server.ts`):** When running on Node.js (`npm run dev` / `npm start`), setting `MCP_NEXUS_DATA_FILE=.data/mcp-nexus-state.json` (paired with a static `ENCRYPTION_KEY`) atomically persists `mcp_servers`, `execution_logs` (with `agent_name`), `adminConfig`, and in-memory R2 entries across restarts with `0600` file permissions.
