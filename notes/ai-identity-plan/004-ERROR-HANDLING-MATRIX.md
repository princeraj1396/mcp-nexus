# 004 — Comprehensive Error Handling Matrix (`AIID`)

- **Initiative:** `AI-Identity & Instructions` (`AIID`)
- **Anchored Baseline:** `BASELINE-10`

---

## 1. Existing Verified Error Handling Already Active in App (`BASELINE-10`)

| Layer | File & Reference | Exact Behavior Already Implemented |
| --- | --- | --- |
| **HTTP Edge Auth** | `src/index.ts:116-130` | Constant-time `SECRET_SLUG` validation; stealth `404` on invalid secret (browser setup redirect when pending). |
| **Body & Headers Guard** | `src/index.ts:37-57, 90-102` | `413 Payload too large` above `1 MiB`; strict `X-Content-Type-Options`, `Referrer-Policy`, `Cache-Control: no-store`. |
| **Unbound D1/R2 Guard** | `src/admin/routes.ts:289-300, 1131-1139` & `src/server.ts:60-76` | Graceful `503 UNBOUND_D1` / `503 UNBOUND_R2` HTTP responses and structured MCP `isError: true` guidance instead of worker crash. |
| **Legacy Un-migrated D1 Fallback** | `src/storage/d1.ts:427-432, 464-495, 543-577` | Catches missing column SQLite errors (`isMissingAgentNameColumnError`) and transparently falls back to legacy queries. |
| **Secret Redaction** | `src/utils/crypto.ts`, `src/server.ts:44-49`, `src/index.ts:241-252` | Redacts `SECRET_SLUG`, `ENCRYPTION_KEY`, `ADMIN_PASSWORD`, auth headers, and OAuth secrets from all logs and error strings. |
| **Admin Auth & CSRF** | `src/admin/auth.ts` | PBKDF2-SHA256 verification, HMAC-SHA256 `HttpOnly` cookie, 429 rate limiting, and Origin/Referer CSRF check. |
| **SSRF & Timeout Guards** | `src/proxy/transport.ts`, `src/proxy/client.ts` | Blocks private/loopback/CGNAT/metadata hosts, caps redirects at 3 hops, bounded timeouts, and safe `429 Retry-After` / `5xx` error reporting. |

---

## 2. New Error Handling & Defensive Guards To Add Per Phase

| Phase | Scenario / Failure Mode | Planned Guard & Exact Response |
| --- | --- | --- |
| **`AIID-Phase-01`** | SQLite rejects `ALTER TABLE ADD COLUMN short_id TEXT UNIQUE` | Never use inline `UNIQUE` in `ALTER TABLE`; use plain `ALTER TABLE` + `CREATE UNIQUE INDEX IF NOT EXISTS` in `scripts/cf-auto-setup.mjs` and `schema.sql`. |
| **`AIID-Phase-01`** | Random 5-char `short_id` collides with existing server | Loop collision check (`SELECT 1 FROM mcp_servers WHERE UPPER(short_id) = UPPER(?)`) up to 8 attempts; on rare exhaustion return clear 500 error without overwriting existing rows. |
| **`AIID-Phase-01`** | Worker runs before Cloudflare D1 schema upgrade completes (`no such column: short_id`, `no such column: ai_instruction`, `no such table: mcp_groups` / `gateway_settings`) | Add explicit SQLite missing-column / missing-table fallback guards in `src/storage/d1.ts` (`listMcpServers`, `getMcpServerByAlias`, `listGroups`, `getGatewaySetting`) so Gateway & Control Panel never crash mid-deploy. |
| **`AIID-Phase-01`** | Legacy local JSON snapshot file (`server.ts`) loaded without `groups` or `settings` arrays | Treat `parsed.groups` and `parsed.settings` as optional arrays defaulting to empty `[]`, preserving 100% legacy v1 snapshot compatibility. |
| **`AIID-Phase-02`** | AI passes an unknown 5-char `short_id` or unknown `alias` to `call_tool`, `edit_mcp`, or `disconnect_mcp` | Return structured MCP `{ isError: true, text: "MCP server '<id>' not found (by alias or short ID). Call list_mcps to inspect IDs and aliases." }`. |
| **`AIID-Phase-02`** | AI connects with `?groups=Work` (`allowedGroups`) and attempts lookup via `short_id` belonging to a restricted group | Check `isGroupAllowed(record.group_name, allowedGroupSet)` *after* `resolveMcpServerByIdentifier`; deny with clear group access-denied MCP error (`isError: true`) without leaking restricted group instructions. |
| **`AIID-Phase-02`** | `DB` unbound during `initialize` handshake when reading `master_ai_instruction` | Wrap `getGatewaySetting` inside `try/catch` in `handleMcpRequest`; proceed cleanly with default `mcp-nexus` gateway guidance so MCP connection never fails on boot. |
| **`AIID-Phase-03`** | Invalid group name, oversized description (`>500`), oversized AI instruction (`>2000`), or oversized Master Instruction (`>10000`) | Zod validation returns HTTP `400 Validation failed` with exact field-level issue details. |
| **`AIID-Phase-03`** | Deleting default `"General"` group or renaming a group onto an already existing group name | `DELETE /api/admin/groups/General` rejected with `400 Bad Request`; `PATCH` name conflict rejected with `409 Conflict`. |
| **`AIID-Phase-03`** | Legacy D1 database missing `mcp_groups` / `gateway_settings` when admin attempts write | Detect missing table error and return clear actionable `503 SCHEMA_MIGRATION_PENDING` JSON guidance instead of opaque `500`. |
| **`AIID-Phase-04`** | Browser clipboard blocked on `short_id` copy or modal/page validation failure on Group / Master Instruction save | Inline localized alert banner inside modal/page + toast error message; preserve unsaved textarea draft on API failure so operator never loses typed instructions. |
