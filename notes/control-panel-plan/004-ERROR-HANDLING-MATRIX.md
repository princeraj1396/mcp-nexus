# 004 — Error Handling Inventory & Planned Hardening Matrix (`mcp-nexus` Control Panel + Multi-Auth)

- **Baseline Reference:** `BASELINE-02` (`notes/BASELINE/02_NODE_CONTROL_PANEL_PRE_UPDATE_BASELINE.md`)
- **Last Updated:** `2026-12-17`

---

## 1. Currently Implemented Error Handling (Verified in `BASELINE-02`)

| Module | Lines | Error Condition | Current Behavior | Response / Status |
| --- | --- | --- | --- | --- |
| `src/index.ts` | `11-39` | All HTTP responses & `204`/`205`/`304` null-body responses | `applySecurityHeaders` sets `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`, `Cache-Control: no-store` (non-SSE), preserving null-body statuses | Hardened HTTP response |
| `src/index.ts` | `48-51` | Missing/empty `env.SECRET_SLUG` | Rejects request before routing | HTTP `500` `{ error: "Server misconfigured" }` |
| `src/index.ts` | `53-56` | Invalid `/:secret` path segment | Constant-time compare fails; hides route existence | HTTP `404` `{ error: "Not found" }` |
| `src/index.ts` | `58-67` | Oversized `Content-Length` (>1 MiB) on `/:secret/*` | Rejects after constant-time secret check before invoking MCP transport | HTTP `413` `{ error: "Payload too large" }` |
| `src/index.ts` | `78-112` | Error inside `handleMcpRequest` | Calls `cleanup()` (`transport.close()`, `server.close()`), rethrows to `app.onError` | HTTP `500` `{ error: "Internal server error" }` |
| `src/index.ts` | `120-122` | Unknown route | Fallback `app.notFound` handler | HTTP `404` `{ error: "Not found" }` |
| `src/index.ts` | `124-134` | Unhandled Worker exception | Redacts `SECRET_SLUG`, `ENCRYPTION_KEY`, and auth patterns via `redactSensitiveText` before `console.error`; wraps `500` with `applySecurityHeaders` | HTTP `500` `{ error: "Internal server error" }` |
| `src/utils/crypto.ts` | `18-30`, `66-104` | Malformed base64, invalid `<iv>:<ct>`, wrong IV length, wrong key/corrupted ciphertext | Throws clear cryptographic validation/decryption error | Propagated to caller |
| `src/utils/crypto.ts` | `119-153` | Sensitive token / secret echoed in error strings | `redactSensitiveText` replaces literal secrets & `Bearer`/`Basic`/`Token`/`Authorization` patterns with `[REDACTED]` | Safe sanitized string |
| `src/server.ts` | `35-42` | Missing/empty `env.ENCRYPTION_KEY` | Throws clear misconfiguration error caught by tool handler | MCP `{ isError: true }` |
| `src/server.ts` | `85-113`, `209-221`, `312-320`, `422-424`, `473-490` | Invalid meta-tool arguments | Zod v4 validation rejects invalid alias/URL/offset/limit/clearAuth/includeSchemas | MCP JSON-RPC validation error |
| `src/server.ts` | `229-245` | `list_mcps({ alias })` called for unknown alias | Returns clear `isError: true` message without exposing credentials | MCP `{ isError: true }` |
| `src/server.ts` | `183-199`, `288-302`, `356-412`, `449-463`, `508-522` | All 5 meta-tool failures | Caught & redacted via `getSafeErrorMessage`; remote `isError` redacted before R2 offload & D1 `execution_logs` | MCP `{ isError: true }` |
| `src/proxy/transport.ts` | `24-149` | Malformed URL, non-HTTP(S), localhost/`.local`, private/CGNAT/multicast IPv4, private/mapped IPv6 | Throws explicit SSRF / protocol error before network call | Propagated to `connect_mcp` / `call_tool` |
| `src/proxy/transport.ts` | `158-249` | HTTP 3xx redirect to blocked target, invalid `Location`, or >3 redirect hops | `createSafeFetch` uses `redirect: "manual"`, validates every hop via `validateRemoteMcpUrl`, cancels body, strips cross-origin `Authorization`, cleans POST->GET headers | Propagated to `connect_mcp` / `call_tool` |
| `src/proxy/transport.ts` | `271-299` | Remote connect timeout (`12s`) | Rejects `Promise.race`, suppresses losing promise rejection, closes client, clears timer | Propagated; triggers SSE fallback in `auto` mode |
| `src/proxy/transport.ts` | `348-361` | Both Streamable HTTP and SSE fail in `auto` mode | Throws combined error naming both transport failures | Propagated to `connect_mcp` / `call_tool` |
| `src/proxy/client.ts` | `16-38`, `94-116`, `132-151` | Stalled `listTools()` (`15s`) or `callTool()` (`25s`) | `withTimeout` rejects cleanly, suppresses losing rejection, clears timer, `finally { await cleanup(); }` closes client | Propagated to `src/server.ts` |
| `src/proxy/client.ts` | `40-46` | Non-serializable tool content | `safeJsonStringify` falls back to `String(value)` | Never throws |
| `src/storage/d1.ts` | `23-40` | Corrupted JSON in `tools_cache` | `parseToolsCache` catches `JSON.parse` failure, returns `[]` | Graceful degradation |
| `src/storage/d1.ts` | `146-175` | `execution_logs` write failure | Caught & logged via `console.error`; never blocks tool result | Graceful degradation |
| `src/storage/r2.ts` | `22-42`, `109-120` | Invalid R2 key / traversal / missing object / object >10 MiB | Throws explicit validation, not-found, or size-limit error (cancelling `object.body` before throwing on `> MAX_R2_READ_BYTES`) | Propagated to `read_r2_output` |
| `server.ts` | `180-210` | Missing `SECRET_SLUG` or `ENCRYPTION_KEY` in Node dev mode | Logs warning and assigns development fallback / ephemeral key | Server boots cleanly |

---

## 2. Planned Error Handling Additions (`CP-Phase-01` – `CP-Phase-07`)

| ID | Target Module | Error Condition | Planned Handling & Response | Target Phase | Status |
| --- | --- | --- | --- | --- | --- |
| `CP-EH-01` | `src/admin/auth.ts`, `src/index.ts` | `ADMIN_PASSWORD` missing in production or invalid login credentials | Returns `500` if unconfigured (or `409 setupRequired` when bootstrap allowed) and `401` `{ error: "Invalid credentials" }` with constant-time compare | `CP-Phase-02` | `COMPLETED` |
| `CP-EH-02` | `src/admin/auth.ts` | Brute-force login attempts (>10 failed attempts / 5 min per IP) | Returns `429` `{ error: "Too many login attempts. Please retry later." }` with `Retry-After` header | `CP-Phase-02` | `COMPLETED` |
| `CP-EH-03` | `src/admin/auth.ts`, `src/utils/crypto.ts` | Missing, tampered, or expired HMAC session cookie on `/api/admin/*` | Clears invalid cookie and returns `401` `{ error: "Unauthorized" }` | `CP-Phase-02` | `COMPLETED` |
| `CP-EH-04` | `src/admin/auth.ts` | Cross-origin state-changing browser request (CSRF `POST`/`PATCH`/`DELETE` mismatching `Origin`/`Referer`) | Rejects with `403` `{ error: "Forbidden cross-origin request" }` | `CP-Phase-02` | `COMPLETED` |
| `CP-EH-05` | `src/proxy/oauth.ts` | OAuth `authorization_url` or `token_url` targets localhost, private IP, or non-HTTP(S) scheme | Validate through `validateRemoteMcpUrl` before generating URL or fetching tokens; throw explicit SSRF error | `CP-Phase-03` | `COMPLETED` |
| `CP-EH-06` | `src/proxy/oauth.ts`, `src/admin/routes.ts` | OAuth callback has missing/expired/replayed `state`, provider `error=` query param, or token exchange failure | Delete consumed/expired state, redact any secrets in provider error, render safe error HTML / `400` without leaking `client_secret` | `CP-Phase-03` / `CP-Phase-05` | `COMPLETED` |
| `CP-EH-07` | `src/proxy/oauth.ts`, `src/server.ts` | OAuth 2.0 MCP server invoked via `call_tool` before user completes OAuth authorization or after refresh token revocation | Return clear `isError: true` message: `"OAuth 2.0 authorization required or expired for '<alias>'. Re-authorize in the Control Panel (/admin)."` | `CP-Phase-03` / `CP-Phase-04` | `COMPLETED` |
| `CP-EH-08` | `src/proxy/oauth.ts` | OAuth token endpoint stalls or returns non-JSON / invalid `access_token` | Enforce `12s` `AbortController` timeout on token requests; parse safely and redact secrets in error output | `CP-Phase-03` | `COMPLETED` |
| `CP-EH-09` | `src/server.ts`, `src/admin/routes.ts` | `edit_mcp` or `PATCH /api/admin/servers/:alias` targets non-existent alias, or renames `newAlias` to an already-taken alias | Return `isError: true` (MCP) or `404` / `409` JSON conflict error without partial state corruption | `CP-Phase-04` / `CP-Phase-05` | `COMPLETED` |
| `CP-EH-10` | `src/admin/routes.ts` | Malformed JSON body or Zod schema violation on `/api/admin/*` | Catch `SyntaxError` & `ZodError`, return clean `400` `{ error: "Validation failed", details: ... }` | `CP-Phase-05` | `COMPLETED` |
| `CP-EH-11` | `src/storage/d1.ts`, `src/admin/routes.ts` | Invalid `group_name` (empty, >40 chars, unsafe characters) | `normalizeGroupName` validates (`1-40` chars, trimmed, fallback `"General"` on empty/omitted) and throws clear validation error | `CP-Phase-01` / `CP-Phase-05` | `COMPLETED` |
| `CP-EH-12` | `src/admin/ui.ts` | Network offline, expired session (`401`) during UI action, or API failure inside Control Panel | Auto-switch UI back to Login view on `401`, display dismissible inline error banner, never lose unsaved modal state on `400`/`502` | `CP-Phase-06` | `COMPLETED` |
