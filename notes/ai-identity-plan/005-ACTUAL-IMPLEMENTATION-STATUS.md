# 005 — Actual Implementation Status Ledger (`BASELINE-10` -> `AIID`)

- **Baseline Reference:** `BASELINE-11` (`2026-12-18`, upgraded from `BASELINE-10`)
- **Automated Verification At `BASELINE-11`:** `10 / 10` suites (**`82 / 82` tests passing**, 100% pass rate), `compile_applet` PASS, `tsc --noEmit` PASS, `ZERO NODE IMPORTS IN src/`, `npm run build:pages` PASS

---

## 1. Actually Working Features Verified Right Now (At `BASELINE-10`)

| Feature Area | Live Verified Status | Exact Code Proof Files |
| --- | --- | --- |
| **Master MCP Gateway (`/:secret/mcp`, `/:secret/sse`)** | **WORKING** (Constant-time slug guard, Streamable HTTP + SSE, security headers) | `src/index.ts`, `src/server.ts` |
| **6 Meta-Tools (`connect_mcp`, `edit_mcp`, `list_mcps`, `call_tool`, `disconnect_mcp`, `read_r2_output`)** | **WORKING** (Zod validated, secret-redacted errors, `alias` lookup) | `src/server.ts` |
| **Per-MCP `description` Field** | **WORKING** (Stored in D1 `mcp_servers.description`, exposed in REST & `list_mcps`, compact input `#srv-desc`) | `schema.sql:7`, `src/storage/d1.ts`, `src/admin/ui.ts:1676` |
| **Group Filter (`mcp_servers.group_name`)** | **WORKING** (Derived via `GROUP BY group_name`; no dedicated group metadata table yet) | `src/storage/d1.ts:398-413`, `src/admin/ui.ts:2086-2100` |
| **Multi-Auth Engine (No Auth, Bearer AES-256-GCM, OAuth 2.0 PKCE / M2M)** | **WORKING** (Single-flight token refresh, D1 race recovery, 401 retry) | `src/proxy/oauth.ts`, `src/proxy/client.ts` |
| **R2 Oversized Output Offloading (`>15,000` chars)** | **WORKING** (Paginated R2 reads up to 10 MiB, audit logs with `agent_name`) | `src/storage/r2.ts`, `src/storage/d1.ts` |
| **Ultra-Compact Control Panel UI (`/admin`)** | **WORKING** (13px dense layout, dual-theme, Gateway Hub, KPI cards, Drawer Inspector, Auth-Topbar overlap fixed) | `src/admin/ui.ts` |
| **Cloudflare Pages & Node.js Parity** | **WORKING** (`functions/[[path]].ts`, `scripts/cf-auto-setup.mjs`, `server.ts` atomic snapshot) | `functions/[[path]].ts`, `scripts/cf-auto-setup.mjs`, `server.ts` |

---

## 2. New Features Planned Per Phase (Live Tracking Table)

| Phase ID | Features To Be Added | Current Actual Status |
| --- | --- | --- |
| **`AIID-Phase-01`** | 5-character `short_id` generator (`crypto.getRandomValues`) & unique index, `ai_instruction` column, `mcp_groups` & `gateway_settings` tables, `resolveMcpServerByIdentifier`, group merge logic, auto-setup & Node mock parity | **COMPLETED & VERIFIED (`78/78` tests, `build:pages` PASS)** (`schema.sql`, `src/types.ts`, `src/utils/crypto.ts`, `src/storage/d1.ts`, `scripts/cf-auto-setup.mjs`, `server.ts`) |
| **`AIID-Phase-02`** | Native `McpServer(..., { instructions })` entry delivery, `[Master Gateway Instruction]` in `list_mcps`, `alias` OR `short_id` dual routing in all meta-tools, Group Identity & Per-MCP AI Instructions in `list_mcps` | **COMPLETED & VERIFIED (`78/78` tests, `build:pages` PASS)** (`src/server.ts`, `src/index.ts`) |
| **`AIID-Phase-03`** | Admin API support for `short_id` + `aiInstruction`, `/api/admin/groups*` Group Identity CRUD, and `/api/admin/instructions` Master Entry Instruction API | **COMPLETED & VERIFIED (`78/78` tests, `build:pages` PASS)** (`src/admin/routes.ts`) |
| **`AIID-Phase-04`** | Compact UI: 5-char `short_id` copy badge in grid rows, upgraded Description + AI Instruction fields in Server Modal, `+ Add Group` button + Group Identity Modal, `AI Instructions` sidebar page & editor | **COMPLETED & VERIFIED (`78/78` tests, `build:pages` PASS, Playwright Light/Dark/Mobile PASS)** (`src/admin/ui.ts`) |
| **`AIID-Phase-05`** | Full Vitest regression suite expansion (`tests/ai-identity.test.ts`), `project/` + `docs/` sync, and `BASELINE-11` freeze | **COMPLETED & VERIFIED (`10/10` suites, `82/82` tests, `build:pages` PASS, zero `src/` edits)** (`tests/ai-identity.test.ts`, `project/**`, `docs/**`, `notes/BASELINE/11_*`) |

---

## 3. Pending Execution Backlog
- **None (`5 / 5` `AIID` phases complete and frozen at `BASELINE-11`).** Ready for Cloudflare Worker / Pages rebuild and deployment whenever the operator chooses.
