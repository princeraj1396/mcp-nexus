# 005 — Actual Implementation Status Tracker (`mcp-nexus`)

- **Baseline Commit:** `52ef25b8829b355ab0ef8e4c95509e9a8730ceec`
- **Latest Code Commit:** `a0929900e8ce1db052bc556d4f1625ed51be2647` (`Phase-01`)
- **Last Updated:** 2026-12-17

---

## 1. Currently Working Features (Verified)

| Feature / Capability | Implementation Path | Verification Status |
| --- | --- | --- |
| Public `/health` endpoint (`GET /health`) | `src/index.ts:12-14` | Implemented & typechecked |
| Constant-time secret-path auth middleware (`/:secret/*`) | `src/index.ts:17-29`, `src/utils/crypto.ts:106-117` | Implemented & typechecked |
| Stateless Master MCP mount on `/:secret/mcp` and `/:secret/sse` | `src/index.ts:31-76` | Implemented & typechecked |
| Transport & server lifecycle cleanup (`close()` on finish/error/abort) | `src/index.ts:37-71` | Implemented & typechecked |
| AES-GCM 256-bit encrypt/decrypt with random 12-byte IV (`crypto.subtle`) | `src/utils/crypto.ts:32-104` | Implemented & typechecked |
| Chunked Base64 conversion (stack-safe for large secrets) | `src/utils/crypto.ts:8-16` | Implemented & typechecked |
| **Secret redaction across errors, logs & R2 error offloads** *(Phase-01)* | `src/utils/crypto.ts:119-151`, `src/server.ts`, `src/index.ts:83-91` | Implemented & typechecked (`a092990`) |
| **Safe credential preservation on `connect_mcp` reconnect (`clearAuth`)** *(Phase-01)* | `src/server.ts:76-135` | Implemented, typechecked & Zod schema verified (`a092990`) |
| D1 `mcp_servers` upsert, lookup, list (`has_auth` projection), delete | `src/storage/d1.ts:42-144` | Implemented & typechecked |
| D1 `execution_logs` non-blocking telemetry writer | `src/storage/d1.ts:146-175` | Implemented & typechecked |
| R2 offloading for tool outputs `> 15,000` chars with 2,000-char preview & UUID key | `src/storage/r2.ts:47-83` | Implemented & typechecked |
| R2 paginated reader with strict regex & percent-encoding traversal guard | `src/storage/r2.ts:21-41`, `95-133` | Implemented & typechecked |
| SSRF URL validation (HTTP/HTTPS, localhost, `.local`, private IPv4, IPv6 ULA/link-local/hex-mapped) | `src/proxy/transport.ts:22-145` | Implemented & typechecked |
| Dual-transport remote connector (Streamable HTTP -> SSE fallback, 12s connect timeout) | `src/proxy/transport.ts:154-271` | Implemented & typechecked |
| Remote tool discovery (`discoverRemoteMcp`) & execution (`executeRemoteTool`) | `src/proxy/client.ts:53-117` | Implemented & typechecked |
| All 5 Master MCP meta-tools (`connect_mcp`, `list_mcps`, `call_tool`, `disconnect_mcp`, `read_r2_output`) | `src/server.ts:44-455` | Implemented, typechecked & Zod v4 -> JSON Schema verified |
| D1 SQLite schema (`mcp_servers`, `execution_logs`, 2 indexes) | `schema.sql:1-31` | Ready for `db:init:local` / `db:init:remote` |
| TypeScript strict compilation (`npm run typecheck`) | `tsconfig.json`, `package.json` | Verified passing (`0` errors) |

---

## 2. Working Features Added After Each Production Phase

- **After Phase-01 (`COMPLETED` — `a092990`):**
  - `redactSensitiveText(...)` scrubs literal secrets (`SECRET_SLUG`, `ENCRYPTION_KEY`, `authHeader`/`decryptedAuth`) and `Bearer`/`Basic`/`Token`/`Authorization` patterns across all 5 meta-tools, D1 `execution_logs.error_message`, R2 error offloads, and `app.onError`.
  - `connect_mcp` preserves existing encrypted credentials on reconnect unless `clearAuth: true` is explicitly passed.
- **After Phase-02 (`PENDING`):** Redirect-safe SSRF `fetch`, CGNAT/multicast IPv4 blocking, and `15s`/`25s` remote execution timeouts.
- **After Phase-03 (`PENDING`):** HTTP security headers, 1 MiB body-size cap (`413`), R2 `customMetadata`, and 10 MiB R2 read memory cap.
- **After Phase-04 (`PENDING`):** Context-safe `list_mcps` filtering (`alias`, `includeSchemas`) and shared `APP_VERSION`.
- **After Phase-05 (`PENDING`):** Automated Vitest unit & integration test suite, `wrangler deploy --dry-run` script, and Gitea CI workflow.
- **After Phase-06 (`PENDING`):** Full verified user & operator documentation under `docs/`.

---

## 3. Still Pending / Not Yet Working (Remaining Gap List)

1. **Automated Tests (`0` tests):** No unit or integration tests exist yet (`Phase-05`).
2. **CI Pipeline:** No `.gitea/workflows/ci.yml` exists yet (`Phase-05`).
3. **SSRF Redirect Protection & Execution Timeouts:** `fetch` follows redirects by default, CGNAT/multicast IPv4 not yet blocked, and `listTools()`/`callTool()` have no timeout (`Phase-02`).
4. **HTTP Security Headers & Request Body Limit:** Missing `nosniff`/`no-store`/`413` guard (`Phase-03`).
5. **R2 Read Memory Ceiling & Metadata:** `object.text()` has no size guard yet (`Phase-03`).
6. **Context-Safe `list_mcps` Filtering:** No `alias` or `includeSchemas` option yet (`Phase-04`).
7. **User Documentation (`docs/`):** All guide files under `docs/` are still empty placeholders (`Phase-06`).
8. **Live Cloudflare Provisioning:** `wrangler.toml` still has `PLACEHOLDER_D1_DATABASE_ID`; D1 database, R2 bucket, and production secrets (`SECRET_SLUG`, `ENCRYPTION_KEY`) have not yet been provisioned on Cloudflare (see `006-PRODUCTION-DEPLOYMENT-CHECKLIST.md`).
