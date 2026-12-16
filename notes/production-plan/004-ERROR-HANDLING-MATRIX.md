# 004 — Error Handling Inventory & Hardening Matrix (`mcp-nexus`)

- **Baseline Commit:** `52ef25b8829b355ab0ef8e4c95509e9a8730ceec`
- **Latest Applied Code Commit:** `a0929900e8ce1db052bc556d4f1625ed51be2647` (`Phase-01`)
- **Last Updated:** 2026-12-17

---

## 1. Currently Implemented Error Handling

| Module | Lines | Error Condition | Current Behavior | Response / Status |
| --- | --- | --- | --- | --- |
| `src/index.ts` | `18-21` | Missing/empty `env.SECRET_SLUG` | Rejects request before routing | HTTP `500` `{ error: "Server misconfigured" }` |
| `src/index.ts` | `23-26` | Invalid `/:secret` path segment | Constant-time compare fails; hides route existence | HTTP `404` `{ error: "Not found" }` |
| `src/index.ts` | `37-48`, `68-71` | Error inside `handleMcpRequest` | Calls `cleanup()` (`transport.close()`, `server.close()`), rethrows to `app.onError` | HTTP `500` `{ error: "Internal server error" }` |
| `src/index.ts` | `79-81` | Unknown route | Fallback `app.notFound` handler | HTTP `404` `{ error: "Not found" }` |
| `src/index.ts` | `83-91` | Unhandled Worker exception *(Hardened in Phase-01)* | Redacts `SECRET_SLUG`, `ENCRYPTION_KEY`, and auth patterns via `redactSensitiveText` before `console.error`, returns generic JSON error | HTTP `500` `{ error: "Internal server error" }` |
| `src/utils/crypto.ts` | `119-151` | Sensitive token / secret echoed in error strings *(Added in Phase-01)* | `redactSensitiveText` replaces literal secrets & `Bearer`/`Basic`/`Token`/`Authorization` patterns with `[REDACTED]` | Safe sanitized string |
| `src/server.ts` | `35-42` | Missing/empty `env.ENCRYPTION_KEY` | Throws clear misconfiguration error caught by tool handler | MCP `{ isError: true }` |
| `src/server.ts` | `57-85`, `240-248`, `350-352`, `400-418` | Invalid meta-tool arguments | Zod v4 validation rejects invalid alias/URL/offset/limit/clearAuth | MCP JSON-RPC validation error |
| `src/server.ts` | `146-163` | `connect_mcp` failure *(Hardened in Phase-01)* | Caught & redacted via `getSafeErrorMessage`; never leaks `authHeader`, `SECRET_SLUG`, or `ENCRYPTION_KEY` | MCP `{ isError: true }` |
| `src/server.ts` | `219-233` | `list_mcps` D1 failure *(Hardened in Phase-01)* | Caught & redacted via `getSafeErrorMessage` | MCP `{ isError: true }` |
| `src/server.ts` | `256-267` | `call_tool` unknown alias | Early return before remote call | MCP `{ isError: true }` (`not found`) |
| `src/server.ts` | `285-339` | `call_tool` remote/decrypt/R2 failure *(Hardened in Phase-01)* | Redacts `result.rawText` before R2 offload when `result.isError`, redacts caught errors before D1 `execution_logs` & MCP return | MCP `{ isError: true }` |
| `src/server.ts` | `356-391` | `disconnect_mcp` unknown alias or D1 error *(Hardened in Phase-01)* | Early return if `deleted === false`, or catch & redact D1 error | MCP `{ isError: true }` |
| `src/server.ts` | `436-450` | `read_r2_output` invalid key or missing object *(Hardened in Phase-01)* | Caught & redacted via `getSafeErrorMessage` | MCP `{ isError: true }` |
| `src/proxy/transport.ts` | `109-145` | Malformed URL, non-HTTP(S) protocol, localhost/`.local`/private IPv4/IPv6 | Throws explicit SSRF / protocol error before network call | Propagated to `connect_mcp` / `call_tool` |
| `src/proxy/transport.ts` | `185-208` | Remote connect timeout (`12s`) | Rejects `Promise.race`, closes client, clears timer | Propagated; triggers SSE fallback in `auto` mode |
| `src/proxy/transport.ts` | `250-270` | Both Streamable HTTP and SSE fail in `auto` mode | Throws combined error naming both transport failures | Propagated to `connect_mcp` / `call_tool` |
| `src/proxy/client.ts` | `13-19` | Non-serializable tool content | `safeJsonStringify` falls back to `String(value)` | Never throws |
| `src/proxy/client.ts` | `83-85`, `114-116` | Error during `listTools()` or `callTool()` | `finally { await cleanup(); }` closes remote client | Propagated to `src/server.ts` |
| `src/storage/d1.ts` | `23-40` | Corrupted JSON in `tools_cache` | `parseToolsCache` catches `JSON.parse` failure, returns `[]` | Graceful degradation |
| `src/storage/d1.ts` | `146-175` | `execution_logs` write failure | Caught & logged via `console.error`; never blocks tool result | Graceful degradation |
| `src/storage/r2.ts` | `21-41` | Invalid R2 key, traversal `..`, or bad `%` encoding | Throws explicit validation error before `bucket.get()` | Propagated to `read_r2_output` |
| `src/storage/r2.ts` | `103-106` | Missing R2 object (`null`) | Throws `R2 object not found for key "..."` | Propagated to `read_r2_output` |
| `src/utils/crypto.ts` | `17-29`, `69-87`, `98-102` | Malformed base64, invalid `<iv>:<ct>`, wrong IV length, wrong key/corrupted ciphertext | Throws clear cryptographic validation/decryption error | Propagated to `call_tool` / `connect_mcp` |

---

## 2. Missing / Planned Production Error Handling Upgrades

| ID | Target File | Missing Error Case | Planned Handling | Target Phase | Status |
| --- | --- | --- | --- | --- | --- |
| `EH-01` | `src/utils/crypto.ts`, `src/server.ts`, `src/index.ts` | Remote error message or stack trace echoes `Authorization` token, `SECRET_SLUG`, or `ENCRYPTION_KEY` | Redact exact secrets & `Bearer`/`Basic`/`Token`/`Authorization` patterns with `[REDACTED]` before returning, logging, R2 offloading, or saving to `execution_logs` | `Phase-01` | `COMPLETED` (`a092990`) |
| `EH-02` | `src/proxy/client.ts` | Remote MCP hangs indefinitely during `listTools()` or `callTool()` after handshake succeeds | Enforce `15s` timeout on `listTools()` and `25s` timeout on `callTool()` with `clearTimeout` + `cleanup()` and structured timeout error | `Phase-02` | `PENDING` |
| `EH-03` | `src/proxy/transport.ts` | Remote MCP responds with HTTP 3xx redirect to private/loopback IP or excessive redirect loop (>3 hops) | Handle redirects manually (`redirect: "manual"`), re-run `validateRemoteMcpUrl` on every hop, throw explicit error on blocked redirect target or >3 redirects | `Phase-02` | `PENDING` |
| `EH-04` | `src/index.ts` | Oversized HTTP request body (>1 MiB `Content-Length`) sent to `/:secret/mcp` or `/:secret/sse` | Reject immediately with HTTP `413 Payload Too Large` `{ error: "Payload too large" }` before invoking MCP transport | `Phase-03` | `PENDING` |
| `EH-05` | `src/storage/r2.ts` | Oversized R2 object (>10 MiB) read via `read_r2_output` risking Worker 128 MB OOM | Check `object.size > MAX_R2_READ_BYTES` before calling `object.text()` and return a clear size-limit error | `Phase-03` | `PENDING` |
| `EH-06` | `src/server.ts` | `list_mcps({ alias })` called for an alias that does not exist | Return clear structured message or `isError: true` stating the alias was not found | `Phase-04` | `PENDING` |
