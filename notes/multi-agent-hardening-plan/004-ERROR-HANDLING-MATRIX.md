# 004 — Error Handling Matrix (Active Multi-Agent Resilience & Error Boundaries)

- **Audited Baseline:** `BASELINE-06` -> **`BASELINE-07`** (`notes/BASELINE/07_MULTI_AGENT_HARDENED_BASELINE_FREEZE.md`)
- **Status:** All baseline and multi-agent error boundaries (`ERR-MAH-01` through `ERR-MAH-06`) are **100% ACTIVE & VERIFIED** across 78 automated regression tests.

---

## Part 1 — Error Handling Already Implemented & Verified (`BASELINE-06`)

| Area | File & Lines | Trigger Condition | Current Behavior |
| --- | --- | --- | --- |
| **Secret Slug Stealth** | `src/index.ts:116-130, 194-199` | Missing/invalid `/:secret` or unknown non-HTML path | Returns `500 {"error":"Server misconfigured"}` or `404 {"error":"Not found"}` with zero secret leak (`302 -> /admin` only for HTML browsers when setup/bindings pending) |
| **Trailing-Slash `/admin/`** | `src/index.ts:77-78` | Visiting `/admin/` or `/admin/*` | Clean `302 -> /admin` redirect |
| **Payload Cap** | `src/index.ts:90-100, 132-141` | `Content-Length > 1 MiB` on `/api/admin/*` or `/:secret/*` | Returns `413 {"error":"Payload too large"}` |
| **Unhandled Worker Boundary** | `src/index.ts:201-212` | Any uncaught exception | Redacts `SECRET_SLUG`, `ENCRYPTION_KEY`, `ADMIN_PASSWORD`; logs sanitized message; returns `500 {"error":"Internal server error"}` |
| **Admin Brute-Force & CSRF** | `src/admin/auth.ts:53-92, 156-187, 381-396` | `>= 10` failed logins in 5m or mismatched `Origin`/`Host` | Returns `429` with `Retry-After` or `403 {"error":"Forbidden cross-origin request"}` |
| **Unbound D1 / R2 (`Pages Build #1`)** | `src/admin/routes.ts:289-300, 972-978, 1130-1138`, `src/server.ts:59-75, 895-908` | `env.DB` or `env.STORAGE` absent before Build #1 Retry | Returns `503` JSON (`UNBOUND_D1` / `UNBOUND_R2`), `503` OAuth HTML, or structured MCP `isError: true`; `/api/admin/session` emits `bindingsPending: true` |
| **SSRF & Redirect Limits** | `src/proxy/transport.ts:24-249` | `localhost`, `.local`, private/CGNAT/link-local IPv4/IPv6, >3 redirects, non-http(s) | Throws explicit `Blocked remote MCP URL target...` or redirect cap error; strips `Authorization` on cross-origin redirect |
| **Dual-Transport Fallback & Timeouts** | `src/proxy/transport.ts:273-295, 341-360`, `src/proxy/client.ts:16-41` | Hung connection (`12s`), `listTools` (`15s`), `callTool` (`25s`), OAuth fetch (`12s`) | Cleans up client, tries SSE if Streamable HTTP fails in `"auto"`, throws clear timeout/combined transport error |
| **OAuth 2.0 Config/State/Token Errors** | `src/proxy/oauth.ts:54-99, 401-477`, `src/admin/routes.ts:980-1108` | Invalid PKCE state, denied consent, missing tokens, failed refresh | Cleans expired states, renders CSP-locked error HTML (`400`/`401`/`404`/`502`/`503`), or throws actionable `Re-authorize in /admin` error |
| **MCP Meta-Tool Boundaries** | `src/server.ts:122-1043` | Bad Zod inputs, missing alias, R2 read >10 MiB, remote error, `execution_logs` failure | Never throws raw exceptions out of tool handlers; always returns structured MCP `{ isError: true, content: [...] }` with secrets redacted |
| **R2 Offload Guard** | `src/storage/r2.ts`, `src/server.ts:866-874` | Tool output `> 15,000` chars or object `> 10 MiB` on read | Writes full output to R2 (`outputs/...`) and returns chunk summary; refuses >10 MiB full read cleanly |

---

## Part 2 — Error Handling & Resilience Additions Planned (`MAH-Phase-01` .. `MAH-Phase-03`)

| Planned ID | Target Phase | File(s) | Failure Scenario | Planned Safe Behavior |
| --- | --- | --- | --- | --- |
| **`ERR-MAH-01`** | `MAH-Phase-01` (**ACTIVE**) | `src/proxy/oauth.ts` | Two concurrent AI agents trigger refresh on the same expiring OAuth 2.0 alias (rotating refresh token collision) | Coalesce in-flight refreshes per alias/token snapshot (`Map`); if upstream fails while D1 already received a newer token from another isolate, re-read D1 & return fresh token cleanly |
| **`ERR-MAH-02`** | `MAH-Phase-01` + `MAH-Phase-03` (**ACTIVE**) | `src/proxy/client.ts`, `src/server.ts` | Upstream provider revokes an `oauth2` access token before `expiresAt` and returns HTTP `401 Unauthorized` | Detect `401` once, call `resolveServerAuthHeader({ ..., forceRefresh: true })`, and retry the tool call / discovery once with redacted logs across both direct proxy calls and live MCP `call_tool` |
| **`ERR-MAH-03`** | `MAH-Phase-02` (**ACTIVE**) | `src/proxy/transport.ts`, `src/proxy/client.ts` | Remote MCP returns `429 Too Many Requests` (with/without `Retry-After`) under multi-agent burst | Parse safe `Retry-After` seconds/date and throw explicit, actionable `Rate limited (HTTP 429)... Retry after ~Ns` error instead of raw SDK JSON errors |
| **`ERR-MAH-04`** | `MAH-Phase-02` (**ACTIVE**) | `src/proxy/transport.ts`, `src/proxy/client.ts` | Temporary upstream `502`/`503`/`504` or network drop during idempotent `tools/list` (`discoverRemoteMcp`) | Classify `502`/`503`/`504` clearly and retry `discoverRemoteMcp` **once** (`~250ms` backoff); **never** auto-retry non-idempotent `call_tool` writes |
| **`ERR-MAH-05`** | `MAH-Phase-03` (**ACTIVE**) | `src/server.ts`, `src/index.ts` | Agent connected with `?readonly=true` tries `connect_mcp`/`edit_mcp`/`disconnect_mcp`, or `?groups=` agent calls out-of-scope alias | Reject cleanly with `{ isError: true }` (`Read-only agent mode...` / `Access denied... outside this agent's allowed groups`) with zero D1/R2 mutation |
| **`ERR-MAH-06`** | `MAH-Phase-03` (**ACTIVE**) | `src/storage/d1.ts`, `scripts/cf-auto-setup.mjs` | Edge isolate queries `execution_logs.agent_name` on an existing D1 database before schema upgrade finishes | `cf-auto-setup.mjs` auto-adds `agent_name` via `ALTER TABLE`, AND `d1.ts` catches `no such column` to fall back cleanly to 6-column logs without crashing |
