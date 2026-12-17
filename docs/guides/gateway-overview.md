# Gateway Overview

`mcp-nexus` exposes a unified Hono HTTP gateway (`src/index.ts`) combining the `/admin` Web Control Panel, authenticated `/api/admin/*` + `/api/oauth/callback` endpoints, and stealth `/:secret/*` MCP protocol endpoints.

## HTTP Routes

| Route | Method(s) | Auth Required | Behavior |
| --- | --- | --- | --- |
| `/health` | `GET` | No | Returns `200` `{"status":"ok","service":"mcp-nexus"}` |
| `/` | `GET` | No | Redirects browser (`Accept: text/html`) `302` → `/admin`; non-HTML clients receive `404` `{"error":"Not found"}` |
| `/admin` | `GET` | Session checked client-side | Serves self-contained Control Panel HTML with strict `Content-Security-Policy` (`ADMIN_PANEL_CSP`) and zero embedded secrets |
| `/api/admin/session` | `GET` | No | Returns `{ authenticated, username, setupRequired, configured }` |
| `/api/admin/setup` | `POST` | Same-Origin CSRF + `ALLOW_ADMIN_SETUP=true` | One-time first-run administrator creation (`password >= 8` chars) + sets `HttpOnly` signed session cookie |
| `/api/admin/login` | `POST` | Same-Origin CSRF + Credentials + Rate Limit | Constant-time login; sets HMAC-SHA256 signed `HttpOnly` session cookie |
| `/api/admin/logout` | `POST` | Same-Origin CSRF | Clears `mcp_nexus_admin` session cookie |
| `/api/admin/*` | `GET`/`POST`/`PATCH`/`DELETE` | Valid HMAC Session + Same-Origin CSRF | Control API for overview, servers CRUD/test, OAuth start, execution logs (`GET /api/admin/logs?alias=&agent=&limit=`), and R2 inspection |
| `/api/oauth/callback` | `GET` | Valid HMAC Session + One-Time `state` | Verifies PKCE OAuth authorization callback, exchanges & encrypts tokens, syncs tools, renders CSP-locked result HTML |
| `/:secret/mcp` | `ALL` | Constant-time `SECRET_SLUG` | Stateless Master MCP Server (Streamable HTTP; optional `?agent=`, `?readonly=true`, `?groups=`) |
| `/:secret/sse` | `ALL` | Constant-time `SECRET_SLUG` | Stateless Master MCP Server (SSE-compatible path; optional `?agent=`, `?readonly=true`, `?groups=`) |
| Any other path | `ALL` | — | Returns `404` `{"error":"Not found"}` |

## Opt-In Per-Agent Scoping (Multi-Agent Environments)

Multiple AI agents (Claude, Cursor, Windsurf, Codex CLI, background workers) can safely share the same `/:secret/mcp` (or `/:secret/sse`) URL simultaneously. If you want per-agent attribution or least-privilege guardrails without modifying global `/admin` settings, append optional query parameters (or headers—query parameters take precedence):

| Query Param | Header Fallback | Behavior |
| --- | --- | --- |
| `?agent=<name>` | `x-mcp-agent` | Tags `execution_logs.agent_name` (sanitized up to 64 chars) so `/admin` Logs and `/api/admin/logs?agent=` show which agent ran each call |
| `?readonly=true` *(or `1`, `yes`)* | `x-mcp-readonly` | Allows `list_mcps`, `call_tool`, and `read_r2_output`, while blocking registry mutations (`connect_mcp`, `edit_mcp`, `disconnect_mcp`) with `isError: true` |
| `?groups=Work,DevTools` | `x-mcp-groups` | Restricts `list_mcps` and `call_tool` exclusively to servers inside the specified comma-separated groups (max 25 groups, <= 40 chars each) |

Connections that omit these parameters keep full unrestricted administrator tool parity.

## Security Controls

- **Constant-Time Secret Validation:** `/:secret/*` validates the path segment against `env.SECRET_SLUG` via `constantTimeEqual` (never collides with `/api/*`). Missing/blank `SECRET_SLUG` returns `500` `{"error":"Server misconfigured"}`; mismatched slugs return `404`.
- **Admin Session & Brute-Force Protection:** Admin cookies use HMAC-SHA256 signatures tied to `env.ENCRYPTION_KEY`; >10 failed logins in 5 minutes per IP return `429` + `Retry-After`.
- **1 MiB Body-Size Cap (`413`):** Enforced on `/api/admin/*` and authenticated `/:secret/*` requests when declared `Content-Length > 1,048,576`.
- **Baseline Security Headers:** Every response receives `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`, and `Cache-Control: no-store` (non-SSE); `/admin` and `/api/oauth/callback` additionally enforce strict Content Security Policy headers.
- **Redacted Error Logging:** Unhandled exceptions in `app.onError` are scrubbed via `redactSensitiveText` against `SECRET_SLUG`, `ENCRYPTION_KEY`, `ADMIN_PASSWORD`, and auth token patterns before logging.
