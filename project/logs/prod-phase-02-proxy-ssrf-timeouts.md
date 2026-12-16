# Production Phase-02 Log — Proxy SSRF Redirect Guard & Execution Timeouts

- **Date:** 2026-12-17
- **Commit SHA:** `46658429da5c094c9511ca9dbb4644b7ce0b0a16` (`4665842`)
- **Audit IDs Resolved:** `F-02` (HIGH), `F-04` (HIGH), `EH-02`, `EH-03`
- **Status:** `COMPLETED`

## Exact Code Changes (Scope Locked)
1. **`src/proxy/transport.ts`**:
   - Added CGNAT (`100.64.0.0/10`) and multicast/reserved (`>= 224.0.0.0`) IPv4 checks to `isPrivateIpv4`.
   - Added exported `createSafeFetch(initialOrigin, authHeader?)` used unconditionally by both `StreamableHTTPClientTransport` and `SSEClientTransport`:
     - Validates the initial URL and every `301`/`302`/`303`/`307`/`308` redirect `Location` target via `validateRemoteMcpUrl` (`redirect: "manual"`, max `3` hops).
     - Cancels unread redirect response streams (`response.body?.cancel()`).
     - Strips `Authorization` on any cross-origin request or redirect.
     - Applies RFC-compliant POST-to-GET conversion & `Content-Type`/`Content-Length` cleanup on `303` and `301`/`302` POST redirects.
   - Added unhandled-rejection suppression on `client.connect(transport)` when the `12s` connect timeout wins `Promise.race`.
2. **`src/proxy/client.ts`**:
   - Added `withTimeout<T>(operation, timeoutMs, label)` with `clearTimeout` in `finally` and unhandled-rejection suppression on timed-out losing promises.
   - Wrapped `client.listTools()` with `LIST_TOOLS_TIMEOUT_MS = 15_000` and `client.callTool(...)` with `TOOL_CALL_TIMEOUT_MS = 25_000`.

## Scope-Lock & Verification Proof
- **Modified Code Files:** `src/proxy/transport.ts`, `src/proxy/client.ts` (zero changes to `src/index.ts`, `src/server.ts`, `src/storage/*`, `src/utils/crypto.ts`, `src/types.ts`, `schema.sql`, `wrangler.toml`, `package.json`, or `docs/**`).
- **Verification:** `npm run typecheck` (`tsc --noEmit`) passed with exit code `0`.
