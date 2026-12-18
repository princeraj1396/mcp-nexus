# 03 — Tech Stack and Engineering Rules

## Complete Technology Stack

| Layer | Technology | Purpose & Rationale |
| --- | --- | --- |
| **Compute & Runtime** | Cloudflare Workers (`src/index.ts`), Cloudflare Pages Functions (`functions/[[path]].ts`), + Node.js (`@hono/node-server` + `tsx`) | Edge-deployable Web-Standard core (`src/` + `functions/`) runnable locally/containerized via Node.js (`server.ts`) |
| **HTTP Framework** | `hono` | Ultra-lightweight Web-Standard router & middleware for MCP endpoints, REST Control API, OAuth callbacks, and `/admin` UI |
| **MCP Protocol SDK** | `@modelcontextprotocol/sdk` | Official `McpServer`, `Client`, `WebStandardStreamableHTTPServerTransport`, `StreamableHTTPClientTransport`, `SSEClientTransport` |
| **Runtime Validation** | `zod` | Strict schema validation for all 6 Master MCP meta-tools and `/api/admin/*` payloads |
| **Relational Database** | Cloudflare D1 (`env.DB`) / Local Snapshot In-Memory D1 (`server.ts`) | Stores `mcp_servers` (`short_id`, groups, descriptions, `ai_instruction`, multi-auth encrypted config/tokens, cached tools), `mcp_groups`, `gateway_settings`, `oauth_states`, `execution_logs`, and `admin_config` |
| **Object Storage** | Cloudflare R2 (`env.STORAGE`) / In-Memory R2 (`server.ts`) | Stores offloaded large tool outputs (`> 15,000` chars) under `outputs/` |
| **Cryptography** | Web Standard `crypto.subtle` & `crypto.getRandomValues` | AES-256-GCM credential encryption, HMAC-SHA256 session tokens, PBKDF2-SHA256 admin hashes, SHA-256 PKCE `S256`, unbiased 5-char `short_id`, constant-time equality |
| **Testing & Quality** | TypeScript (`strict: true`), Vitest | Strict compile checks and full regression suite (`78` tests across `9` test files) |

---

## Modular Codebase Layout

Every file has a single, strict responsibility:

- `src/index.ts` — Hono entry point, security headers, `GET /admin`, browser `GET /` → `/admin` redirect, `/api/admin/*` auth + REST mounts, `/:secret/*` constant-time router, and redacted `onError`.
- `src/server.ts` — Master MCP Server and 6 meta-tools (`connect_mcp`, `edit_mcp`, `list_mcps`, `call_tool`, `disconnect_mcp`, `read_r2_output`).
- `src/types.ts` — Shared domain interfaces (`AuthType`, `OAuth2Config`, `OAuth2TokenBundle`, `McpServerRecord`, `McpGroupRecord`, `GatewaySettingRecord`, `ExecutionLogRecord`, `OAuthStateRecord`, `Env`).
- `src/admin/auth.ts` — Admin setup/login/logout, HMAC signed cookies, brute-force limiter, CSRF Origin check, and `requireAdminSession`.
- `src/admin/routes.ts` — Authenticated Control REST endpoints (`/api/admin/*`) and PKCE OAuth callback (`/api/oauth/callback`).
- `src/admin/ui.ts` — Self-contained `/admin` Control Panel HTML/CSS/JS + `ADMIN_PANEL_CSP`.
- `src/proxy/transport.ts` — Dual-transport auto-detection (Streamable HTTP → SSE) + SSRF URL/redirect guard (`createSafeFetch`).
- `src/proxy/oauth.ts` — SSRF-checked OAuth 2.0 PKCE `S256`, Client Credentials, refresh rotation, and unified `resolveServerAuthHeader`.
- `src/proxy/client.ts` — Remote MCP discovery & execution wrappers (`discoverRemoteMcpForRecord`, `executeRemoteToolForRecord`).
- `src/storage/d1.ts` — Parameterized D1 queries for `mcp_servers` (dual `alias`/`short_id` lookup), `mcp_groups`, `gateway_settings`, `oauth_states`, `admin_config`, and `execution_logs`.
- `src/storage/r2.ts` — R2 offloading (`> 15,000` chars) and bounded chunk reader (`<= 10 MiB`).
- `src/utils/crypto.ts` — AES-256-GCM encryption, HMAC-SHA256 tokens, PBKDF2 passwords, `generateShortId`, constant-time equality, and secret redaction.
- `functions/[[path]].ts` — Cloudflare Pages Functions catch-all adapter forwarding all requests directly to `app.fetch`.
- `scripts/cf-build-pages.mjs` — Pages static output preparer creating `dist/_routes.json` and `dist/.keep` without `dist/index.html`.
- `scripts/cf-auto-setup.mjs` — Zero-dependency idempotent Cloudflare REST API v4 provisioner for D1 (`mcp-nexus-db`), `schema.sql`, R2 (`mcp-nexus-storage`), Pages bindings, non-overwriting secrets, and git-ignored `wrangler.pages.toml`.
- `server.ts` — Node.js entrypoint (`@hono/node-server`) with in-memory D1/R2 stubs and optional atomic JSON snapshot persistence (`MCP_NEXUS_DATA_FILE`).

---

## Strict AI Agent Guardrails (DOs and DON'Ts)

### DON'Ts (Hard Prohibitions)
1. **DO NOT import Node.js built-in modules anywhere in `src/` or `functions/`** — keep edge runtime code 100% Web-Standard APIs (`node:*` imports are restricted solely to `server.ts`, build scripts under `scripts/`, and test tooling).
2. **DO NOT expose `/sse`, `/mcp`, `/api/admin/*`, or `/api/oauth/callback` without auth** — `/:secret/*` requires constant-time `SECRET_SLUG` validation; `/api/admin/*` and `/api/oauth/callback` require valid HMAC session authentication + same-origin CSRF checks.
3. **DO NOT embed secrets in `/admin` HTML or return decrypted tokens/secrets** in API payloads, MCP responses, `execution_logs`, or R2 dumps.
4. **DO NOT interpolate user input into SQL strings** — always use `.bind(...)`.
5. **DO NOT use `innerHTML` with untrusted values** in `src/admin/ui.ts` or `/api/oauth/callback`.

### DOs (Mandatory Practices)
1. **DO return structured MCP errors** (`isError: true`) and clean JSON error responses with `redactSensitiveText`.
2. **DO validate all meta-tool and Control API inputs with Zod** before network, crypto, or DB operations.
3. **DO generate fresh 12-byte random IVs** (`crypto.getRandomValues(new Uint8Array(12))`) for every AES-256-GCM encryption.
4. **DO enforce the 15,000-character R2 offload threshold** and update `notes/`, `project/`, and `docs/` (including `README.md` and `MANIFEST.md`) with every code change.
