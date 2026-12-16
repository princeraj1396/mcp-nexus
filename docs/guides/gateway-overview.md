# Gateway Overview

`mcp-nexus` exposes a stateless Hono HTTP gateway (`src/index.ts`) designed for headerless MCP clients.

## HTTP Routes

| Route | Method(s) | Auth Required | Behavior |
| --- | --- | --- | --- |
| `/health` | `GET` | No | Returns `200` `{"status":"ok","service":"mcp-nexus"}` |
| `/:secret/mcp` | `ALL` | Constant-time `SECRET_SLUG` | Stateless Master MCP Server (Streamable HTTP) |
| `/:secret/sse` | `ALL` | Constant-time `SECRET_SLUG` | Stateless Master MCP Server (SSE-compatible path) |
| Any other path | `ALL` | — | Returns `404` `{"error":"Not found"}` |

## Security Controls

- **Constant-Time Secret Validation:** `/:secret/*` compares the path segment against `env.SECRET_SLUG` via `constantTimeEqual` (no length short-circuiting). Missing/blank `SECRET_SLUG` returns `500` `{"error":"Server misconfigured"}`; mismatched slugs return `404` to hide route existence.
- **1 MiB Body-Size Cap (`413`):** After secret validation succeeds, requests with a `Content-Length` header exceeding `1,048,576` bytes are rejected with `413` `{"error":"Payload too large"}` before invoking the MCP transport.
- **Baseline Security Headers:** Every response (including `app.onError` `500` responses) receives:
  - `X-Content-Type-Options: nosniff`
  - `Referrer-Policy: no-referrer`
  - `Cache-Control: no-store` (skipped on `text/event-stream` SSE responses)
- **Redacted Error Logging:** Unhandled exceptions in `app.onError` are scrubbed via `redactSensitiveText` against `SECRET_SLUG`, `ENCRYPTION_KEY`, and auth token patterns before logging to `console.error`.
