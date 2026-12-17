# 02 — Pre-Control-Panel & Multi-Auth Baseline Freeze (`mcp-nexus` `v1.0.0-node`)

> **STATUS:** `ACTIVE CANONICAL BASELINE` (Supersedes `01_PRODUCTION_BASELINE_FREEZE.md` after Node.js / AI Studio runtime migration; `00_BASELINE_FREEZE.md` and `01_PRODUCTION_BASELINE_FREEZE.md` remain immutable archived checkpoints)

- **Baseline ID:** `BASELINE-02`
- **Freeze Date:** `2026-12-17`
- **Application Version (`APP_VERSION`):** `1.0.0` (`src/types.ts:3`)
- **Runtime Target:** Node.js `v22.24.0` via `@hono/node-server` (`server.ts`, port `3000`, host `0.0.0.0`) with Web-Standard APIs inside `src/`
- **Purpose of Freeze:** Lock the verified, passing state of `mcp-nexus` immediately **before** implementing the Personal Web Control Panel, Admin Login, Group-Wise MCP Separation, Multi-Auth (`None`, `Bearer`, `OAuth 2.0`), and Full AI Agent Parity (`CP-Phase-01` through `CP-Phase-07`).

---

## 1. Live Forensic Verification Gates (Verified at `BASELINE-02`)

| Verification Gate | Command / Check | Verified Result |
| --- | --- | --- |
| **TypeScript Strict Compilation** | `npm run build` / `npm run typecheck` (`tsc --noEmit`) | **PASS** (`0` errors) |
| **TypeScript Lint Gate** | `npm run lint` (`tsc --noEmit`) | **PASS** (`0` errors) |
| **Automated Test Suite** | `npm test` (`vitest run`) | **PASS** (`6 / 6` files, `50 / 50` tests) |
| **Live HTTP Health Endpoint** | `GET http://127.0.0.1:3000/health` | **PASS** (`200 OK` `{"status":"ok","service":"mcp-nexus"}` + security headers) |
| **Live MCP Initialize Handshake** | `POST http://127.0.0.1:3000/mcp-nexus-dev-secret/mcp` | **PASS** (`200 OK`, `serverInfo: {"name":"mcp-nexus","version":"1.0.0"}`) |
| **Zero Node.js Built-ins in `src/`** | `src/` contains Web Standard APIs only (`server.ts` isolates Node bootstrap) | **PASS** (`0` Node built-ins in `src/`) |

---

## 2. Exact Frozen File Inventory (Measured at `BASELINE-02`)

### Core Runtime & Node Bootstrap
| File Path | Lines | Bytes | Responsibility |
| --- | --- | --- | --- |
| `server.ts` | 228 | 6,645 | Node.js HTTP server (`0.0.0.0:3000`), in-memory D1 & R2 stubs, `SECRET_SLUG` & `ENCRYPTION_KEY` env loading with dev fallbacks |
| `src/index.ts` | 136 | 3,888 | Hono HTTP gateway, `/health`, global security headers, constant-time `/:secret/*` auth, `1 MiB` `413` cap, stateless MCP mount (`/mcp`, `/sse`), stealth `404`, redacted `app.onError` |
| `src/server.ts` | 527 | 16,101 | `createMasterMcpServer` (`APP_VERSION`) + 5 Zod-validated meta-tools (`connect_mcp`, `list_mcps`, `call_tool`, `disconnect_mcp`, `read_r2_output`) |
| `src/types.ts` | 57 | 1,162 | Shared `APP_VERSION = "1.0.0"`, `Env`, `TransportType`, `CachedToolSchema`, `McpServerRecord`, `McpServerPublicInfo`, `ExecutionLogInput`, `ProxyToolCallResult` |
| `src/cloudflare-env.d.ts` | 52 | 1,127 | Minimal `D1Database`, `D1PreparedStatement`, `D1Result`, `R2Bucket`, `R2ObjectBody`, `R2PutOptions` type declarations (Node-compatible without `@cloudflare/workers-types`) |
| `src/proxy/transport.ts` | 362 | 9,864 | `validateRemoteMcpUrl` (SSRF IPv4/CGNAT/multicast/IPv6/hex-mapped), `createSafeFetch` (`redirect: "manual"`, max 3 hops, cross-origin auth strip), `12s` connect timeout, dual-transport fallback |
| `src/proxy/client.ts` | 152 | 3,568 | `discoverRemoteMcp` (`15s` timeout), `executeRemoteTool` (`25s` timeout), `withTimeout` cleanup, `serializeToolContent` |
| `src/storage/d1.ts` | 175 | 4,062 | Parameterized SQL queries (`upsertMcpServer`, `getMcpServerByAlias`, `listMcpServers` with `has_auth` projection, `deleteMcpServer`, non-blocking `logToolExecution`) |
| `src/storage/r2.ts` | 146 | 4,202 | `offloadLargeOutputIfNeeded` (`>15,000` chars, `customMetadata`, `2,000`-char preview), `readR2Output` (traversal guard, `10 MiB` OOM cap + `body.cancel()`) |
| `src/utils/crypto.ts` | 153 | 4,222 | Web Crypto AES-256-GCM (`12`-byte random IV, chunked Base64), `constantTimeEqual`, `redactSensitiveText` |

### Tests, Schema & Config
| File Path | Lines | Bytes | Purpose |
| --- | --- | --- | --- |
| `schema.sql` | 30 | 889 | SQLite/D1 tables (`mcp_servers`, `execution_logs`) + 2 indexes |
| `package.json` | 24 | 513 | Scripts (`dev`, `start`, `build`, `lint`, `typecheck`, `test`) & npm deps |
| `tsconfig.json` | 13 | 292 | Strict ES2022 / ESNext / Bundler (`lib: ["ES2022", "DOM"]`, `types: ["node"]`, `include: ["src/**/*.ts", "src/**/*.d.ts", "server.ts"]`) |
| `vitest.config.ts` | 11 | 240 | Vitest Node runner with `setupFiles: ["tests/setup.ts"]` |
| `.env.example` | 3 | 136 | Node env template (`SECRET_SLUG`, `ENCRYPTION_KEY`) |
| `.dev.vars.example` | 3 | 160 | Wrangler local env template (`SECRET_SLUG`, `ENCRYPTION_KEY`) |
| `tests/setup.ts` | 9 | 263 | Node 18 `globalThis.crypto` polyfill |
| `tests/crypto.test.ts` | 83 | 3,079 | 5 tests: AES-GCM, IV uniqueness, tamper/key rejection, `constantTimeEqual`, `redactSensitiveText` |
| `tests/transport.test.ts` | 134 | 4,507 | 28 tests: SSRF IPv4/IPv6/CGNAT/multicast/hex-mapped + `createSafeFetch` redirects & auth strip |
| `tests/r2.test.ts` | 107 | 3,183 | 4 tests: inline threshold, R2 offload & metadata, pagination/traversal, `10 MiB` OOM guard |
| `tests/d1.test.ts` | 151 | 4,117 | 5 tests: parameterized queries, `has_auth` projection, corrupted cache fallback, log resilience |
| `tests/server.test.ts` | 356 | 12,061 | 3 end-to-end meta-tool suites via `InMemoryTransport` covering all 5 tools |
| `tests/index.test.ts` | 104 | 3,502 | 5 tests: `/health`, `500` missing secret, `404` invalid secret, `413` body cap, MCP `initialize` |

### Frozen Dependencies (`package.json`)
- **Runtime:** `@hono/node-server@^2.1.13`, `@modelcontextprotocol/sdk@^1.32.2`, `hono@^5.0.3`, `tsx@^4.23.16`, `zod@^4.6.7`
- **Dev:** `typescript@^7.0.2`, `vitest@^2.1.8`

---

## 3. Baseline Reconciliation Against Forensic Gap Audit

`BASELINE-02` has been reconciled against `notes/control-panel-plan/001-FORENSIC-GAP-AUDIT.md`:
- Every code line number, file path, and verbatim code block proof in `001-FORENSIC-GAP-AUDIT.md` matches the exact measured files above.
- **Preserved Invariants for `CP-Phase-01` through `CP-Phase-07`:**
  1. `/:secret/mcp` and `/:secret/sse` must remain 100% backward-compatible with all MCP clients and existing tests.
  2. `GET /health` must continue returning `200 { status: "ok", service: "mcp-nexus" }` with baseline security headers.
  3. Zero Node.js built-ins inside `src/` (all Node-only bootstrapping/adapters remain in root `server.ts` or dedicated adapter entrypoints).
  4. Never return decrypted `authHeader`, `oauth_client_secret`, `oauth_access_token`, `oauth_refresh_token`, `SECRET_SLUG`, `ADMIN_PASSWORD`, or `ENCRYPTION_KEY` in any API response, MCP tool output, log, or error message.
  5. All 50 baseline Vitest tests must continue passing (or only receive additive regression coverage) at the end of every phase.
