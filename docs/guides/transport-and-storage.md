# Transport, SSRF Protection & Storage

## Dual-Transport Auto-Detection (`src/proxy/transport.ts`)
In `"auto"` mode (default), `mcp-nexus` first attempts **Streamable HTTP** (`StreamableHTTPClientTransport`) and automatically falls back to **SSE** (`SSEClientTransport`). The resolved transport is saved in D1 `mcp_servers.transport_type` for subsequent `call_tool` invocations.

## SSRF & Redirect Hardening
Every outbound URL and every HTTP `301`/`302`/`303`/`307`/`308` redirect hop is validated by `validateRemoteMcpUrl` and `createSafeFetch`:
- **Allowed protocols:** `http:` and `https:` only.
- **Blocked targets:** `localhost`, `*.localhost`, `*.local`, `0.0.0.0/8`, `10.0.0.0/8`, `100.64.0.0/10` (CGNAT), `127.0.0.0/8`, `169.254.0.0/16` (link-local / cloud metadata), `172.16.0.0/12`, `192.168.0.0/16`, `>= 224.0.0.0` (multicast/reserved), IPv6 `::1`, `::`, ULA (`fc00::/7`), link-local (`fe80::/10`), and IPv4-mapped IPv6 addresses (`::ffff:...`, both decimal and hex forms).
- **Redirect guard:** Uses `redirect: "manual"`, enforces a maximum of **3** hops, cancels unread redirect bodies, strips `Authorization` on any cross-origin redirect, and converts `301`/`302`/`303` POST redirects to `GET` with `Content-Type`/`Content-Length` cleanup.

## Execution Timeouts (`src/proxy/transport.ts`, `src/proxy/client.ts`)
- **Connect / handshake:** `12s`
- **`tools/list` (`discoverRemoteMcp`):** `15s`
- **`tools/call` (`executeRemoteTool`):** `25s`

## Storage (`src/storage/d1.ts`, `src/storage/r2.ts`)
- **Cloudflare D1 (`env.DB`):** Stores `mcp_servers` (with AES-256-GCM `encrypted_auth` and JSON `tools_cache`) and `execution_logs` (non-blocking telemetry).
- **Cloudflare R2 (`env.STORAGE`):** Offloads tool outputs `> 15,000` characters under `outputs/<timestamp>-<alias>-<tool>-<uuid8>.txt` with `customMetadata` (`alias`, `toolName`, `charLength`) and returns a `2,000`-character preview. `readR2Output` rejects traversal keys and refuses objects exceeding `10 MiB` (`MAX_R2_READ_BYTES`) to prevent Worker OOM crashes.
