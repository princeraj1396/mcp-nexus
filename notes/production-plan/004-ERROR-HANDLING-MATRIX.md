# 004 — Error Handling Inventory & Hardening Matrix (`mcp-nexus`)

- **Baseline Commit:** `52ef25b8829b355ab0ef8e4c95509e9a8730ceec`
- **Latest Applied Code Commit:** `266632082d8d1f8d900af64a83d50099ab2d60c4` (`Phase-04`)
- **Last Updated:** 2026-12-17

---

## 1. Currently Implemented Error Handling

| Module | Lines | Error Condition | Current Behavior | Response / Status |
| --- | --- | --- | --- | --- |
| `src/index.ts` | `11-39` | All HTTP responses & `204`/`205`/`304` null-body responses *(Added in Phase-03)* | `applySecurityHeaders` sets `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`, `Cache-Control: no-store` (non-SSE), safely preserving null-body statuses | Hardened HTTP response |
| `src/index.ts` | `48-51` | Missing/empty `env.SECRET_SLUG` | Rejects request before routing | HTTP `500` `{ error: "Server misconfigured" }` |
| `src/index.ts` | `53-56` | Invalid `/:secret` path segment | Constant-time compare fails; hides route existence | HTTP `404` `{ error: "Not found" }` |
| `src/index.ts` | `58-67` | Oversized `Content-Length` (>1 MiB) on `/:secret/*` *(Added in Phase-03)* | Rejects after constant-time secret check before invoking MCP transport | HTTP `413` `{ error: "Payload too large" }` |
| `src/index.ts` | `78-112` | Error inside `handleMcpRequest` | Calls `cleanup()` (`transport.close()`, `server.close()`), rethrows to `app.onError` | HTTP `500` `{ error: "Internal server error" }` |
| `src/index.ts` | `120-122` | Unknown route | Fallback `app.notFound` handler | HTTP `404` `{ error: "Not found" }` |
| `src/index.ts` | `124-134` | Unhandled Worker exception *(Phase-01 & Phase-03)* | Redacts `SECRET_SLUG`, `ENCRYPTION_KEY`, and auth patterns via `redactSensitiveText` before `console.error`; wraps `500` with `applySecurityHeaders` | HTTP `500` `{ error: "Internal server error" }` |
| `src/utils/crypto.ts` | `119-151` | Sensitive token / secret echoed in error strings *(Phase-01)* | `redactSensitiveText` replaces literal secrets & `Bearer`/`Basic`/`Token`/`Authorization` patterns with `[REDACTED]` | Safe sanitized string |
| `src/server.ts` | `35-42` | Missing/empty `env.ENCRYPTION_KEY` | Throws clear misconfiguration error caught by tool handler | MCP `{ isError: true }` |
| `src/server.ts` | `83-112`, `209-221`, `281-289`, `391-393`, `441-459` | Invalid meta-tool arguments *(Updated in Phase-04)* | Zod v4 validation rejects invalid alias/URL/offset/limit/clearAuth/includeSchemas | MCP JSON-RPC validation error |
| `src/server.ts` | `229-243` | `list_mcps({ alias })` called for unknown alias *(Added in Phase-04)* | Returns clear `isError: true` message without exposing credentials or throwing | MCP `{ isError: true }` |
| `src/server.ts` | `146-163`, `219-233`, `256-339`, `356-391`, `436-450` | All 5 meta-tool failures *(Phase-01)* | Caught & redacted via `getSafeErrorMessage`; remote `isError` redacted before R2 offload & D1 `execution_logs` | MCP `{ isError: true }` |
| `src/proxy/transport.ts` | `24-150` | Malformed URL, non-HTTP(S), localhost/`.local`, private/CGNAT/multicast IPv4, private IPv6 *(Hardened in Phase-02)* | Throws explicit SSRF / protocol error before network call | Propagated to `connect_mcp` / `call_tool` |
| `src/proxy/transport.ts` | `159-243` | HTTP 3xx redirect to blocked target, invalid `Location`, or >3 redirect hops *(Added in Phase-02)* | `createSafeFetch` uses `redirect: "manual"`, validates every hop via `validateRemoteMcpUrl`, cancels body, strips cross-origin `Authorization` | Propagated to `connect_mcp` / `call_tool` |
| `src/proxy/transport.ts` | `265-296` | Remote connect timeout (`12s`) *(Hardened in Phase-02)* | Rejects `Promise.race`, suppresses losing promise rejection, closes client, clears timer | Propagated; triggers SSE fallback in `auto` mode |
| `src/proxy/transport.ts` | `335-356` | Both Streamable HTTP and SSE fail in `auto` mode | Throws combined error naming both transport failures | Propagated to `connect_mcp` / `call_tool` |
| `src/proxy/client.ts` | `13-37`, `95-115`, `130-148` | Stalled `listTools()` (`15s`) or `callTool()` (`25s`) *(Added in Phase-02)* | `withTimeout` rejects cleanly, suppresses losing rejection, clears timer, `finally { await cleanup(); }` closes client | Propagated to `src/server.ts` |
| `src/proxy/client.ts` | `39-45` | Non-serializable tool content | `safeJsonStringify` falls back to `String(value)` | Never throws |
| `src/storage/d1.ts` | `23-40` | Corrupted JSON in `tools_cache` | `parseToolsCache` catches `JSON.parse` failure, returns `[]` | Graceful degradation |
| `src/storage/d1.ts` | `146-175` | `execution_logs` write failure | Caught & logged via `console.error`; never blocks tool result | Graceful degradation |
| `src/storage/r2.ts` | `22-42`, `109-119` | Invalid R2 key / traversal / missing object / object >10 MiB *(Hardened in Phase-03)* | Throws explicit validation, not-found, or size-limit error (cancelling `object.body` before throwing on `> MAX_R2_READ_BYTES`) | Propagated to `read_r2_output` |
| `src/utils/crypto.ts` | `17-29`, `69-87`, `98-102` | Malformed base64, invalid `<iv>:<ct>`, wrong IV length, wrong key/corrupted ciphertext | Throws clear cryptographic validation/decryption error | Propagated to `call_tool` / `connect_mcp` |

---

## 2. Missing / Planned Production Error Handling Upgrades

| ID | Target File | Missing Error Case | Planned Handling | Target Phase | Status |
| --- | --- | --- | --- | --- | --- |
| `EH-01` | `src/utils/crypto.ts`, `src/server.ts`, `src/index.ts` | Remote error message or stack trace echoes `Authorization` token, `SECRET_SLUG`, or `ENCRYPTION_KEY` | Redact exact secrets & `Bearer`/`Basic`/`Token`/`Authorization` patterns with `[REDACTED]` | `Phase-01` | `COMPLETED` (`a092990`) |
| `EH-02` | `src/proxy/client.ts` | Remote MCP hangs indefinitely during `listTools()` or `callTool()` after handshake succeeds | Enforce `15s` timeout on `listTools()` and `25s` timeout on `callTool()` with `clearTimeout` + `cleanup()` | `Phase-02` | `COMPLETED` (`4665842`) |
| `EH-03` | `src/proxy/transport.ts` | Remote MCP responds with HTTP 3xx redirect to private/loopback IP or excessive redirect loop (>3 hops) | Handle redirects manually (`redirect: "manual"`), re-run `validateRemoteMcpUrl` on every hop, throw on blocked target or >3 hops | `Phase-02` | `COMPLETED` (`4665842`) |
| `EH-04` | `src/index.ts` | Oversized HTTP request body (>1 MiB `Content-Length`) sent to `/:secret/mcp` or `/:secret/sse` | Reject immediately with HTTP `413 Payload Too Large` `{ error: "Payload too large" }` before invoking MCP transport | `Phase-03` | `COMPLETED` (`1496789`) |
| `EH-05` | `src/storage/r2.ts` | Oversized R2 object (>10 MiB) read via `read_r2_output` risking Worker 128 MB OOM | Check `object.size > MAX_R2_READ_BYTES` before calling `object.text()`, cancel body stream, and return a clear size-limit error | `Phase-03` | `COMPLETED` (`1496789`) |
| `EH-06` | `src/server.ts` | `list_mcps({ alias })` called for an alias that does not exist | Return clear structured message or `isError: true` stating the alias was not found | `Phase-04` | `COMPLETED` (`2666320`) |
