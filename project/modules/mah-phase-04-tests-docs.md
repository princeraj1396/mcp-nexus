# MAH-Phase-04 Module Anatomy — Tests, Documentation & Baseline Freeze

- **Module Scope:** `tests/**`, `docs/**`, `project/**`, `notes/**`
- **Phase:** `MAH-Phase-04` (Multi-Agent Hardening Initiative)
- **Role:** Comprehensive regression test harness, full documentation synchronization, and canonical baseline freeze (`BASELINE-07`).

---

## 1. Test Harness Anatomy (`tests/**`)

| Test File | Total Tests | MAH Features Covered |
| --- | --- | --- |
| `tests/oauth.test.ts` | 6 | Concurrent OAuth single-flight refresh coalescing (`inFlightOAuthRefreshes`), cross-isolate D1 token rotation race recovery on `invalid_grant`, and `forceRefresh: true` bypassing valid `expiresAt` |
| `tests/d1.test.ts` | 6 | `logToolExecution` & `listExecutionLogs` with `agent_name`, plus defensive catch of SQLite `no such column: agent_name` falling back to legacy 6-column `INSERT` / 8-column `SELECT` |
| `tests/server.test.ts` | 6 | `McpAgentContext` (`readOnly: true`, `allowedGroups: ["Work"]`, `agentName: "cursor"`), mutating tool blocking (`connect_mcp`, `edit_mcp`, `disconnect_mcp`), `list_mcps` & `call_tool` group filtering, `call_tool` `401 Unauthorized` 1-time forced refresh retry, and `agent_name` audit logging |
| `tests/index.test.ts` | 7 | Opt-in `?agent=`, `?readonly=true`, and `?groups=Work,DevTools` query extraction, with `x-mcp-agent`, `x-mcp-readonly`, and `x-mcp-groups` header support |
| `tests/admin.test.ts` | 3 | Admin execution logs mock handling sequential `alias` & `agent_name` bindings, testing `GET /api/admin/logs?agent=cursor` filtering |
| `tests/transport.test.ts` | 30 | `parseRetryAfterSeconds` clamping (`1s` minimum, `3600s` cap), `formatUpstreamHttpError` (`429` & `502`/`503`/`504`), body cancellation, and 1-time transient `503` retry in read-only `discoverRemoteMcp` vs non-retry on mutating `executeRemoteTool` |
| `tests/cf-pages.test.ts` | 11 | `scripts/cf-auto-setup.mjs` additive migration on legacy D1 databases missing `agent_name`, verifying `ALTER TABLE execution_logs ADD COLUMN agent_name TEXT NOT NULL DEFAULT '';` and `CREATE INDEX IF NOT EXISTS idx_execution_logs_agent_name ON execution_logs (agent_name);` |
| `tests/crypto.test.ts` | 5 | AES-256-GCM encryption/decryption, constant-time comparison, HMAC session tokens, and sensitive text redaction |
| `tests/r2.test.ts` | 4 | Large payload offloading (`>15,000` chars), metadata writing, and paginated `read_r2_output` |

**Total Suite:** **9 test files, 78 passing tests.**

---

## 2. Documentation Architecture Sync (`docs/**`)

The documentation was updated across 9 core files to accurately reflect real, implemented code with zero guesswork:

1. `docs/ARCHITECTURE.md`: Added `McpAgentContext` in the system overview, documented opt-in query parameters and headers, updated 6 meta-tools specifications, and added `agent_name` to `execution_logs` D1 table schema.
2. `docs/guides/gateway-overview.md`: Added dedicated **Opt-In Per-Agent Scoping** table mapping `?agent=`, `?readonly=true`, and `?groups=` to their respective header fallbacks and behaviors.
3. `docs/guides/meta-tools.md`: Documented `readOnly` blocks on `connect_mcp`, `edit_mcp`, and `disconnect_mcp`, `?groups=` scoping on `list_mcps` and `call_tool`, and automatic `401` forced refresh retry in `call_tool`.
4. `docs/guides/transport-and-storage.md`: Documented dual-transport resolution, `401`/`429` SSE skip, safe `Retry-After` parsing, idempotent discovery retry vs non-retry on mutating calls, single-flight OAuth refresh deduplication, D1 rotation race recovery, and un-migrated D1 fallback.
5. `docs/guides/control-panel-and-oauth.md`: Documented `[agent: <name>]` badge in Activity & R2 Logs drawer and `/api/admin/logs?agent=` filter.
6. `docs/workflows/index.md`: Added Workflow #6 detailing concurrent multi-agent connections with optional read-only or group scoping.
7. `docs/help/troubleshooting.md`: Added troubleshooting rows for upstream rate-limiting (`429`), gateway outages (`502/503/504`), read-only agent blocks, and group scoping denials.
8. `docs/help/faq.md`: Added FAQ explaining concurrent multi-agent connections, single-flight refresh coalescing, and agent scoping.
9. `docs/getting-started/installation.md`: Updated test suite verification count to 78 tests across 9 test files.

---

## 3. Baseline Freeze (`BASELINE-07`)

The active canonical baseline was advanced from `BASELINE-06` to `BASELINE-07` in `notes/BASELINE/07_MULTI_AGENT_HARDENED_BASELINE_FREEZE.md`. All 4 phases of the Multi-Agent Hardening initiative are completed, fully tested, documented, and verified.
