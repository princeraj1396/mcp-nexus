# 01 — Production Baseline Freeze (`mcp-nexus` `v1.0.0`)

> **STATUS:** `ACTIVE CANONICAL BASELINE` (Supersedes archived pre-hardening baseline `00_BASELINE_FREEZE.md` at `52ef25b`)

- **Baseline ID:** `BASELINE-01`
- **Freeze Date:** `2026-12-17` (Asia/Dhaka)
- **Repository:** `vibtools/mcp-nexus` (`https://dev.vib.tools/vibtools/mcp-nexus`)
- **Branch:** `main`
- **Frozen Commit SHA:** `451c9bb9a961a0fd735c36c5a9876cd77f89b8ca` (`451c9bb`)
- **Application Version (`APP_VERSION`):** `1.0.0`
- **Total Tracked Files (at `451c9bb`):** `107`

---

## 1. Live Forensic Verification Gates (Verified at `451c9bb`)

| Verification Gate | Command / Check | Verified Result |
| --- | --- | --- |
| **TypeScript Strict Compilation** | `npm run typecheck` (`tsc --noEmit`) | **PASS** (`0` errors) |
| **Automated Test Suite** | `npm test` (`vitest run`) | **PASS** (`6 / 6` files, `50 / 50` tests) |
| **Zero Node.js Built-ins in `src/`** | `grep -rnE 'from ["'\'']node:\|require\(' src/` | **PASS** (`0` matches — Web Standard APIs only) |
| **Strictly Headless (Zero UI Files)** | `git ls-files \| grep -E '\.(html\|css\|jsx\|tsx)$'` | **PASS** (`0` UI files) |
| **Zero Placeholder Docs in `docs/`** | `find docs -type f -size -200c` | **PASS** (`0` placeholder files) |
| **Production Hardening Phases** | `notes/production-plan/003-PHASE-COMPLETION-LOG.md` | **PASS** (`6 / 6` phases completed; `F-01`–`F-10` & `EH-01`–`EH-06` resolved) |

---

## 2. Exact Frozen File Inventory (Source, Tests, Config & CI)

Every line count, byte size, and Git blob SHA below was measured directly from commit `451c9bb`.

### Core Runtime (`src/`)
| File Path | Lines | Bytes | Git Blob SHA (`451c9bb`) | Responsibility |
| --- | --- | --- | --- | --- |
| `src/index.ts` | 136 | 3,888 | `cbcbb80a1f53a757c4cfb53d737e29b2e8ae3e9f` | Hono HTTP gateway, `/health`, global security headers (`204`/`205`/`304` safe), constant-time `/:secret/*` auth, `1 MiB` `413` cap, stateless MCP mount, redacted `app.onError` |
| `src/server.ts` | 527 | 16,101 | `2dd94396860be984dc9d5dec52ba1e8892fda3f3` | `createMasterMcpServer` (`APP_VERSION`) + 5 Zod-validated meta-tools, credential preservation (`clearAuth`), `list_mcps` filtering (`alias`, `includeSchemas`), error redaction before R2/D1 |
| `src/types.ts` | 57 | 1,162 | `a9e9bfe2bc6da9104fedc011c679a2f9a6965c02` | Shared `APP_VERSION = "1.0.0"`, Cloudflare `Env` bindings, and domain TypeScript interfaces |
| `src/proxy/transport.ts` | 362 | 9,864 | `8a1318c965ba071f7216548a2259ab237338671c` | `validateRemoteMcpUrl` (IPv4/CGNAT/multicast/IPv6/mapped-hex), `createSafeFetch` (`redirect: "manual"`, max 3 hops, cross-origin auth strip, POST-to-GET cleanup), `12s` connect timeout, dual-transport fallback |
| `src/proxy/client.ts` | 152 | 3,568 | `28469424169a310d5cf189a24e4541b3fb778806` | `discoverRemoteMcp` (`15s` timeout), `executeRemoteTool` (`25s` timeout), `withTimeout` cleanup, safe content serialization |
| `src/storage/d1.ts` | 175 | 4,062 | `d1b6a99e939a714559985526bb58a2ce1d5c3f1b` | Parameterized D1 SQL queries (`upsertMcpServer`, `getMcpServerByAlias`, `listMcpServers` with `has_auth` projection, `deleteMcpServer`, non-blocking `logToolExecution`) |
| `src/storage/r2.ts` | 146 | 4,202 | `de8dc386f617171fca4d705b7370fb7e41f44b14` | `offloadLargeOutputIfNeeded` (`>15,000` chars, `customMetadata`, `2,000`-char preview), `readR2Output` (traversal guard, `10 MiB` OOM cap + `body.cancel()`) |
| `src/utils/crypto.ts` | 153 | 4,209 | `27088552953b3d3004c9120b7617d995ddfe0e7a` | Web Crypto AES-256-GCM (`12`-byte random IV, chunked Base64), `constantTimeEqual`, `redactSensitiveText` |

### Tests, Config & CI
| File Path | Lines | Bytes | Git Blob SHA (`451c9bb`) | Purpose |
| --- | --- | --- | --- | --- |
| `tests/setup.ts` | 9 | 263 | `309f2b5843f2512f0a7511b6d342982a562b3ccc` | Node 18 `globalThis.crypto` polyfill via `node:crypto` `webcrypto` (no-op on Node 19+) |
| `tests/crypto.test.ts` | 83 | 3,079 | `1a6e3b0aab6b2b6cea6de2dba26da29c7b2a449b` | 5 tests: AES-GCM, IV uniqueness, tamper/key rejection, `constantTimeEqual`, `redactSensitiveText` |
| `tests/transport.test.ts` | 134 | 4,507 | `1fbad8a1c947146493af30236e4fb5ba7ea4b6bf` | 28 tests: SSRF IPv4/IPv6/CGNAT/multicast/mapped-hex + `createSafeFetch` redirects & auth strip |
| `tests/r2.test.ts` | 107 | 3,183 | `7bee3616ee175574a88d13f067dcb78d71b275be` | 4 tests: inline threshold, R2 offload & metadata, pagination/traversal, `10 MiB` OOM guard |
| `tests/d1.test.ts` | 151 | 4,117 | `b4ed89965028dddef35fda2b993b1a92193dbb1a` | 5 tests: parameterized queries, `has_auth` projection, corrupted cache fallback, log resilience |
| `tests/server.test.ts` | 356 | 12,061 | `0e8f2ed0810fb4187b7ce1e9cb1de1f3ff162238` | 3 end-to-end meta-tool suites via `InMemoryTransport` covering all 5 tools |
| `tests/index.test.ts` | 104 | 3,502 | `59afa0d04ff23c1f0f99824c330b561b703e249b` | 5 tests: `/health`, `500` missing secret, `404` invalid secret, `413` body cap, MCP `initialize` |
| `package.json` | 25 | 691 | `93014223ce6ff6112fb02ac70abc7f1813cafcce` | Scripts (`dev`, `deploy`, `typecheck`, `test`, `build:check`, `db:init:local`, `db:init:remote`) & deps |
| `tsconfig.json` | 13 | 276 | `211f0abca437334b97ab6897e2c05ddb05ea923c` | Strict ES2022 / ESNext / Bundler config (`include: ["src/**/*.ts"]`) |
| `vitest.config.ts` | 11 | 240 | `7eb948278027b5c81f4877069d3b4b1339d4f1d1` | Vitest Node runner with `setupFiles: ["tests/setup.ts"]` |
| `wrangler.toml` | 28 | 1,088 | `7e47f165eeb618b9d8f864585b158c2789396c99` | Worker config, D1 `DB` (`PLACEHOLDER_D1_DATABASE_ID`), R2 `STORAGE`, `nodejs_compat` |
| `schema.sql` | 30 | 889 | `06c6593cc4d427a0e5b96998ef80aaee6d9cf12d` | D1 SQLite tables (`mcp_servers`, `execution_logs`) + 2 indexes |
| `.dev.vars.example` | 3 | 160 | `990ee999963075c7fc21446c5b82fb39a73b0728` | Local secret template (`SECRET_SLUG`, `ENCRYPTION_KEY`) |
| `.gitea/workflows/ci.yml` | 30 | 513 | `11b890dc6fd202c3dfddd44364f7de252bb79c78` | Gitea Actions CI (Node 22, `npm install`, `npm run typecheck`, `npm test`) |

### Frozen Dependencies (`package.json`)
- **Runtime:** `@modelcontextprotocol/sdk@^1.32.2`, `hono@^5.0.3`, `zod@^4.6.7`
- **Dev:** `@cloudflare/workers-types@^5.20261214.1`, `typescript@^7.0.2`, `vitest@^2.1.8`, `wrangler@^4.175.0`

---

## 3. Exact Runtime Contract & Invariants (Source of Truth)

### HTTP Gateway (`src/index.ts`)
- `GET /health` -> `200` `{ status: "ok", service: "mcp-nexus" }`
- `ALL /:secret/mcp` & `ALL /:secret/sse` -> Constant-time `SECRET_SLUG` check (`500` if env missing, `404` if mismatch) -> `Content-Length > 1_048_576` check (`413` `{ error: "Payload too large" }`) -> Stateless `WebStandardStreamableHTTPServerTransport`
- Global security headers on all responses (including `app.onError`): `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`, `Cache-Control: no-store` (skipped on `text/event-stream`).

### Master Meta-Tools (`src/server.ts`)
1. `connect_mcp(alias, url, authHeader?, transport="auto", clearAuth=false)`
2. `list_mcps(alias?, includeSchemas=true)`
3. `call_tool(alias, toolName, args={})`
4. `disconnect_mcp(alias)`
5. `read_r2_output(key, offset=0, limit=12000)`

### Hardcoded Operational Bounds
- `APP_VERSION`: `"1.0.0"` (`src/types.ts`)
- `MAX_REQUEST_BODY_BYTES`: `1_048_576` (1 MiB) (`src/index.ts`)
- `CONNECTION_TIMEOUT_MS`: `12_000` (12s) (`src/proxy/transport.ts`)
- `MAX_REDIRECTS`: `3` (`src/proxy/transport.ts`)
- `LIST_TOOLS_TIMEOUT_MS`: `15_000` (15s) (`src/proxy/client.ts`)
- `TOOL_CALL_TIMEOUT_MS`: `25_000` (25s) (`src/proxy/client.ts`)
- `LARGE_OUTPUT_THRESHOLD`: `15_000` chars (`src/storage/r2.ts`)
- `MAX_R2_READ_BYTES`: `10 * 1024 * 1024` (10 MiB) (`src/storage/r2.ts`)
- `AES_GCM_IV_LENGTH`: `12` bytes; `MIN_SECRET_REDACTION_LENGTH`: `4` chars (`src/utils/crypto.ts`)

---

## 4. Verified Hardening Chain (`52ef25b` -> `451c9bb`)

| Phase | Code/Test/Doc Commits | Audit IDs Closed | Summary |
| --- | --- | --- | --- |
| **Planning** | `02ac9d7`, `b7a6ba5` | Baseline `00` | Froze `52ef25b` & authored `notes/production-plan/001`–`006` |
| **Phase-01** | `a092990`, `171e050` | `F-01`, `F-03`, `EH-01` | Secret redaction across errors/D1/R2 + safe `connect_mcp` credential preservation (`clearAuth`) |
| **Phase-02** | `4665842`, `ed21756` | `F-02`, `F-04`, `EH-02`, `EH-03` | CGNAT/multicast IPv4 blocks, `createSafeFetch` redirect guard, `15s`/`25s` timeouts |
| **Phase-03** | `1496789`, `85179df` | `F-05`, `F-06`, `EH-04`, `EH-05` | Security headers, `1 MiB` `413` cap, R2 `customMetadata`, `10 MiB` R2 OOM guard |
| **Phase-04** | `2666320`, `09593c6` | `F-07`, `F-10`, `EH-06` | Shared `APP_VERSION` + `list_mcps` `alias` & `includeSchemas` filtering |
| **Phase-05** | `e3c7166`, `cfceba6` | `F-08` | Vitest suite (`50` passing tests), `build:check` script, `.gitea/workflows/ci.yml` |
| **Phase-06** | `c5ce05d`, `5852299`, `451c9bb` | `F-09`, `F-10` | Populated all 17 `docs/` user & operator guides; marked `6 / 6` complete |

---

## 5. Known Non-Code / Operator Items (Not Defects)

1. **Live Cloudflare Provisioning Pending:** `wrangler.toml` intentionally retains `database_id = "PLACEHOLDER_D1_DATABASE_ID"` until the operator runs `npx wrangler d1 create mcp-nexus-db`, `npx wrangler r2 bucket create mcp-nexus-storage`, `npx wrangler secret put SECRET_SLUG`, `npx wrangler secret put ENCRYPTION_KEY`, `npm run db:init:remote`, and `npm run deploy` (see `docs/getting-started/deployment.md`).
2. **Lockfile Policy:** `package-lock.json` is intentionally untracked in Git; CI runs `npm install`.

---

## 6. Continuation Protocol for Future Updates / Fixes (Developer & AI Agent Guide)

When starting any new feature, hotfix, or Phase-07+ initiative from `BASELINE-01`:

1. **Read First:** Read `AGENTS.md` and this file (`notes/BASELINE/01_PRODUCTION_BASELINE_FREEZE.md`).
2. **Verify Clean Starting Point:** Confirm `git rev-parse HEAD` is at or descended from `451c9bb` and run `npm run typecheck && npm test` before editing anything.
3. **Enforce Scope Lock:** Declare the exact list of allowed files before making edits; never touch unrelated modules.
4. **Preserve Non-Negotiable Invariants:**
   - Zero Node.js built-ins in `src/` (Web Standard APIs only).
   - Zero HTML/CSS/React/UI files (strictly headless API).
   - Never return, persist unencrypted, or log `SECRET_SLUG`, `ENCRYPTION_KEY`, or `authHeader`.
   - Maintain `npm run typecheck` (`0` errors) and `npm test` (`100%` passing, adding regression tests for every new behavior or bug fix).
5. **Immutable Freeze Rule:** Never overwrite `00_BASELINE_FREEZE.md` or `01_PRODUCTION_BASELINE_FREEZE.md`. For the next major milestone, create `02_<NAME>_BASELINE_FREEZE.md` and update `notes/BASELINE/MANIFEST.md`.
