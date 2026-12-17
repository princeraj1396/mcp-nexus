# 005 — Actual Implementation Status Ledger (`BASELINE-06` -> `BASELINE-07` Multi-Agent Hardened)

- **Baseline Reference:** `BASELINE-06` -> **`BASELINE-07`** (`2026-12-17`)
- **Automated Verification:** `9 / 9` suites (**`78 / 78` tests passing**, 100% pass rate)

---

## 1. Actually Working Features Right Now (Verified At `BASELINE-07`)

| Feature Area | Live Status | Proof Files |
| --- | --- | --- |
| **Headless Master MCP Gateway (`/:secret/mcp`, `/:secret/sse`)** | **WORKING** (concurrent stateless transport across multiple AI agents) | `src/index.ts`, `src/server.ts`, `functions/[[path]].ts` |
| **Opt-In Per-Agent Context (`?agent=`, `?readonly=true`, `?groups=`)** | **WORKING** (query parameter & `x-mcp-*` header extraction, read-only meta-tool blocks, group filtering, transparent backward compatibility) | `src/index.ts`, `src/server.ts`, `src/types.ts` |
| **6 AI Agent Meta-Tools (`connect_mcp`, `edit_mcp`, `list_mcps`, `call_tool`, `disconnect_mcp`, `read_r2_output`)** | **WORKING** (with `401` OAuth auto-refresh retry and `agent_name` logging) | `src/server.ts` |
| **Web Control Panel (`/admin` + `/admin/` redirect + first-run browser redirect)** | **WORKING** | `src/admin/ui.ts`, `src/admin/auth.ts`, `src/admin/routes.ts`, `src/index.ts` |
| **Durable Admin Auth (`ADMIN_PASSWORD`, D1 `admin_config`, `ALLOW_ADMIN_SETUP=true`, `bindingsPending` UI)** | **WORKING** | `src/admin/auth.ts`, `src/storage/d1.ts`, `schema.sql` |
| **3 Auth Modes (No-Auth, Encrypted Bearer, OAuth 2.0 PKCE + Client Credentials)** | **WORKING** (single-flight refresh coalescing, rotation race recovery, `401` forced retry) | `src/proxy/oauth.ts`, `src/proxy/client.ts`, `src/utils/crypto.ts` |
| **Resilient Transport & SSRF Protection** | **WORKING** (`429 Retry-After` & `502`/`503`/`504` formatting, 1-time read-only discovery retry, `12s`/`15s`/`25s` timeouts) | `src/proxy/transport.ts`, `src/proxy/client.ts`, `src/utils/crypto.ts` |
| **Groups Organization, Execution Logs & `>15,000` Char R2 Offloading** | **WORKING** (additive `agent_name` column, `[agent: ...]` UI badge, `/api/admin/logs?agent=` filter, safe un-migrated D1 fallback) | `src/storage/d1.ts`, `src/storage/r2.ts`, `src/admin/ui.ts` |
| **Cloudflare Pages Functions Adapter & Idempotent Auto-Setup (`cf-auto-setup.mjs`, `cf-build-pages.mjs`, `cf-deploy-pages.mjs`)** | **WORKING** (auto-applies `agent_name` column + index on legacy D1 databases) | `functions/[[path]].ts`, `scripts/cf-*.mjs`, `package.json` |
| **Local/Node Dev & Production Server (`server.ts` + JSON Snapshot Persistence)** | **WORKING** | `server.ts` |

---

## 2. Features Added Per Update Phase (Live Progress Table)

| Phase ID | Features Added | Current Actual Status |
| --- | --- | --- |
| **`MAH-Phase-01`** | Per-alias single-flight OAuth 2.0 token refresh deduplication + D1 race recovery + 1-time `401 Unauthorized` forced token refresh retry | **IMPLEMENTED & VERIFIED (`2026-12-17`)** |
| **`MAH-Phase-02`** | Upstream `429 Retry-After` & `502`/`503`/`504` error classification + 1-time bounded retry for read-only `discoverRemoteMcp` (`tools/list`) | **IMPLEMENTED & VERIFIED (`2026-12-17`)** |
| **`MAH-Phase-03`** | Opt-in `?agent=` / `?readonly=true` / `?groups=` agent context, `execution_logs.agent_name` migration + safe D1 fallback, Control Panel log `[agent: ...]` badge, `/api/admin/logs?agent=`, and `401` retry wiring in `call_tool` | **IMPLEMENTED & VERIFIED (`2026-12-17`)** |
| **`MAH-Phase-04`** | Full Vitest multi-agent regression suite across 7 test files, synchronized `docs/` & `project/`, and `BASELINE-07` freeze | **IMPLEMENTED & VERIFIED (`2026-12-17`)** |

---

## 3. Remaining Pending Backlog Before Completion
- **ZERO PENDING ITEMS.** All 4 phases (`MAH-Phase-01` through `MAH-Phase-04`) are 100% complete, fully tested (`78/78` passing tests), documented across all `docs/` guides, and canonically frozen at `BASELINE-07`.

