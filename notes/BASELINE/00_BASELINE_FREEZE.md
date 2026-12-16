# Baseline Freeze — `mcp-nexus` (Pre-Production Hardening)

- **Freeze Date:** 2026-12-17 (Asia/Dhaka)
- **Repository:** `vibtools/mcp-nexus` (`https://dev.vib.tools/vibtools/mcp-nexus`)
- **Branch:** `main`
- **Frozen Commit SHA:** `52ef25b8829b355ab0ef8e4c95509e9a8730ceec` (`52ef25b`)
- **Commit Message:** `docs: sync schema/config drift and log forensic audit remediation`
- **Typecheck Status:** `npm run typecheck` (`tsc --noEmit`) — **PASS (0 errors)**
- **Automated Tests:** None yet (`0` test files)

---

## 1. Frozen Source & Config Inventory

| File Path | Lines | Responsibility | Baseline Status |
| --- | --- | --- | --- |
| `src/index.ts` | 89 | Hono HTTP entry point, `/health`, constant-time `/:secret/*` middleware, stateless MCP mount | Implemented & typechecked |
| `src/server.ts` | 402 | Master `McpServer` factory + 5 Zod-validated meta-tools | Implemented & typechecked |
| `src/types.ts` | 56 | Cloudflare `Env` bindings & domain TypeScript interfaces | Implemented & typechecked |
| `src/proxy/transport.ts` | 272 | SSRF URL validation + Streamable HTTP / SSE dual-transport connector | Implemented & typechecked |
| `src/proxy/client.ts` | 118 | `discoverRemoteMcp`, `executeRemoteTool`, content serialization | Implemented & typechecked |
| `src/storage/d1.ts` | 176 | Parameterized D1 SQL queries (`mcp_servers`, `execution_logs`) | Implemented & typechecked |
| `src/storage/r2.ts` | 134 | R2 large-output offloading (`>15,000` chars) & paginated retrieval | Implemented & typechecked |
| `src/utils/crypto.ts` | 117 | Web Crypto AES-GCM encrypt/decrypt & constant-time comparison | Implemented & typechecked |
| `schema.sql` | 31 | D1 SQLite schema (`mcp_servers`, `execution_logs`, 2 indexes) | Implemented |
| `wrangler.toml` | 29 | Worker config, D1 (`DB`), R2 (`STORAGE`), `nodejs_compat` | Configured (`PLACEHOLDER_D1_DATABASE_ID`) |
| `package.json` | 23 | Dependencies & scripts (`dev`, `deploy`, `typecheck`, `db:init:*`) | Configured |
| `tsconfig.json` | — | Strict ES2022 / ESNext / Bundler TypeScript config | Configured |

### Frozen Dependencies (`package.json`)
- **Runtime:** `@modelcontextprotocol/sdk@^1.32.2`, `hono@^5.0.3`, `zod@^4.6.7`
- **Dev:** `@cloudflare/workers-types@^5.20261214.1`, `typescript@^7.0.2`, `wrangler@^4.175.0`

---

## 2. Reconciliation: Prior Audit vs. Production-Readiness Audit

### Already Remediated Before Baseline Freeze (Commits `dfd82be` & `52ef25b`)
1. **IPv6 SSRF Hardening (`src/proxy/transport.ts`):** Blocked `::`, `fc00::/7`, `fe80::/10`, and WHATWG hex-normalized IPv4-mapped IPv6 (`::ffff:XXYY:ZZWW`).
2. **R2 Traversal & Key Collision (`src/storage/r2.ts`):** Added strict `SAFE_OUTPUT_KEY_REGEX`, `decodeURIComponent` check, and 8-char UUID suffix.
3. **Transport/Server Cleanup (`src/index.ts`):** Added `transport.close()` and `server.close()` on error, non-SSE completion, and SSE `abort`.
4. **Content Serialization (`src/proxy/client.ts`):** Handled MCP `resource.text` and safe JSON fallback.
5. **Documentation Sync (`README.md`, `AGENTS.md`, `docs/ARCHITECTURE.md`, `project/02`, `project/03`):** Synced D1 columns, R2 bucket name (`mcp-nexus-storage`), and `nodejs_compat` flag.

### Remaining Production-Readiness Gaps (Matched to `notes/production-plan/`)
All remaining bugs, security hardening gaps, reliability timeouts, context-bloat risks, test coverage gaps, and placeholder user docs are documented with exact line numbers and code proofs in:
- `notes/production-plan/001-FORENSIC-PRODUCTION-AUDIT.md` (`F-01` through `F-10`)
- `notes/production-plan/002-PHASE-ROADMAP.md` (`Phase-01` through `Phase-06`)

---

## 3. Baseline Freeze Rules
1. Every production hardening phase (`Phase-01` to `Phase-06`) starts from this verified baseline (`52ef25b`).
2. No phase may modify files outside its declared **Scope Lock**.
3. After each phase completes, `notes/production-plan/003-PHASE-COMPLETION-LOG.md` and `notes/production-plan/005-ACTUAL-IMPLEMENTATION-STATUS.md` must be updated immediately alongside `project/` logs.
