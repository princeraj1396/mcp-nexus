# 002 — A–Z Step-by-Step Production Implementation Roadmap (`mcp-nexus`)

- **Baseline Commit:** `52ef25b8829b355ab0ef8e4c95509e9a8730ceec`
- **Source Audit:** `notes/production-plan/001-FORENSIC-PRODUCTION-AUDIT.md`
- **Total Phases:** `6` (`Phase-01` through `Phase-06`)
- **Execution Policy:** Strict sequential execution. One phase per cycle. Never touch files outside the active phase's **Scope Lock**. Run `npm run typecheck` (and `npm test` from Phase-05 onward) before closing any phase.

---

## Roadmap Overview

| Phase | Title | Audit Findings | Status |
| --- | --- | --- | --- |
| **Phase-01** | Secret Redaction & Safe Credential Lifecycle | `F-01`, `F-03` | `PENDING` |
| **Phase-02** | Proxy SSRF Redirect Guard & Execution Timeouts | `F-02`, `F-04` | `PENDING` |
| **Phase-03** | HTTP Gateway Headers, Body Limits & R2 Memory Guard | `F-05`, `F-06` | `PENDING` |
| **Phase-04** | Context-Safe `list_mcps` Filtering & Shared Version Constant | `F-07`, `F-10` | `PENDING` |
| **Phase-05** | Automated Test Suite, Dry-Run Build & Gitea CI | `F-08` | `PENDING` |
| **Phase-06** | Complete `docs/` User Guides & Pre-Deploy Readiness | `F-09`, `F-10` | `PENDING` |

---

## Phase-01: Secret Redaction & Safe Credential Lifecycle
- **Objective:** Prevent any credential/secret leakage in error responses or `execution_logs`, and stop `connect_mcp` re-runs from silently wiping existing encrypted credentials.
- **Audit IDs:** `F-01`, `F-03`
- **EXACT SCOPE LOCK:**
  - **Allowed Code Files:** `src/utils/crypto.ts`, `src/server.ts`, `src/index.ts` (strictly `app.onError` redaction only)
  - **Allowed Doc/Log Files:** `notes/production-plan/003-PHASE-COMPLETION-LOG.md`, `notes/production-plan/004-ERROR-HANDLING-MATRIX.md`, `notes/production-plan/005-ACTUAL-IMPLEMENTATION-STATUS.md`, `project/**`
  - **Strictly Untouched:** `src/proxy/*`, `src/storage/*`, `src/types.ts`, `schema.sql`, `wrangler.toml`, `package.json`, `docs/**`
- **Implementation Steps:**
  1. Add `redactSensitiveText(input: string, secrets?: Array<string | undefined | null>): string` in `src/utils/crypto.ts`.
  2. Update `src/server.ts` error handlers and `logToolExecution` error persistence to pass all error strings through `redactSensitiveText` with `[env.SECRET_SLUG, env.ENCRYPTION_KEY, authHeader/decryptedAuth]`.
  3. Update `connect_mcp` in `src/server.ts` to add optional `clearAuth?: boolean` (default `false`); when `authHeader` is omitted and `clearAuth` is `false`, preserve & reuse existing `encrypted_auth` from `getMcpServerByAlias(env.DB, alias)`.
  4. Redact error output inside `app.onError` in `src/index.ts`.
- **Verification:** `npm run typecheck` exits `0`; verify `connect_mcp` Zod schema still serializes cleanly via `toJsonSchemaCompat`.

---

## Phase-02: Proxy SSRF Redirect Guard & Execution Timeouts
- **Objective:** Eliminate SSRF redirect bypasses, block CGNAT/multicast IPv4 ranges, and enforce bounded execution timeouts on `listTools()` and `callTool()`.
- **Audit IDs:** `F-02`, `F-04`
- **EXACT SCOPE LOCK:**
  - **Allowed Code Files:** `src/proxy/transport.ts`, `src/proxy/client.ts`
  - **Allowed Doc/Log Files:** `notes/production-plan/*`, `project/**`
  - **Strictly Untouched:** `src/index.ts`, `src/server.ts`, `src/storage/*`, `src/utils/crypto.ts`, `src/types.ts`, `schema.sql`, `wrangler.toml`, `package.json`
- **Implementation Steps:**
  1. In `src/proxy/transport.ts`: add CGNAT (`100.64.0.0/10`) and multicast/reserved (`>= 224.0.0.0`) checks to `isPrivateIpv4`.
  2. In `src/proxy/transport.ts`: replace `authFetch` with always-on `createSafeFetch(initialOrigin, authHeader)` using `redirect: "manual"`, re-validating redirect `Location` URLs via `validateRemoteMcpUrl` (max 3 hops), and stripping `Authorization` on cross-origin redirects.
  3. In `src/proxy/client.ts`: add `withTimeout<T>(promise, timeoutMs, label)` with `clearTimeout` cleanup, applying `LIST_TOOLS_TIMEOUT_MS = 15_000` to `client.listTools()` and `TOOL_CALL_TIMEOUT_MS = 25_000` to `client.callTool(...)`.
- **Verification:** `npm run typecheck` exits `0`.

---

## Phase-03: HTTP Gateway Headers, Body Limits & R2 Memory Guard
- **Objective:** Harden HTTP responses against proxy caching/sniffing, reject oversized request bodies, add R2 custom metadata, and prevent Worker OOM on huge R2 objects.
- **Audit IDs:** `F-05`, `F-06`
- **EXACT SCOPE LOCK:**
  - **Allowed Code Files:** `src/index.ts`, `src/storage/r2.ts`
  - **Allowed Doc/Log Files:** `notes/production-plan/*`, `project/**`
  - **Strictly Untouched:** `src/server.ts`, `src/proxy/*`, `src/storage/d1.ts`, `src/utils/crypto.ts`, `src/types.ts`, `schema.sql`, `wrangler.toml`, `package.json`
- **Implementation Steps:**
  1. In `src/index.ts`: add security headers middleware (`X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`, `Cache-Control: no-store` for non-SSE responses).
  2. In `src/index.ts`: enforce a 1 MiB (`1_048_576` bytes) `Content-Length` guard returning HTTP `413 Payload Too Large` on `/:secret/*`.
  3. In `src/storage/r2.ts`: attach `customMetadata` (`alias`, `toolName`, `charLength`) on `bucket.put(...)`.
  4. In `src/storage/r2.ts`: check `object.size > MAX_R2_READ_BYTES` (10 MiB) before calling `object.text()`, returning a clear actionable error if exceeded.
- **Verification:** `npm run typecheck` exits `0`.

---

## Phase-04: Context-Safe `list_mcps` Filtering & Shared Version Constant
- **Objective:** Prevent `list_mcps` from overflowing AI agent context windows when many MCP servers are connected, and unify the hardcoded version string.
- **Audit IDs:** `F-07`, `F-10`
- **EXACT SCOPE LOCK:**
  - **Allowed Code Files:** `src/types.ts`, `src/server.ts`, `src/proxy/transport.ts` (import `APP_VERSION` only)
  - **Allowed Doc/Log Files:** `notes/production-plan/*`, `project/**`
  - **Strictly Untouched:** `src/index.ts`, `src/storage/*`, `src/utils/crypto.ts`, `schema.sql`, `wrangler.toml`, `package.json`
- **Implementation Steps:**
  1. Export `export const APP_VERSION = "1.0.0";` in `src/types.ts` and use it in `src/server.ts` and `src/proxy/transport.ts`.
  2. Add optional backward-compatible inputs `alias?: string` and `includeSchemas?: boolean` (default `true`) to `list_mcps` in `src/server.ts`.
- **Verification:** `npm run typecheck` exits `0`; verify `list_mcps` JSON Schema via `toJsonSchemaCompat`.

---

## Phase-05: Automated Test Suite, Dry-Run Build & Gitea CI
- **Objective:** Establish automated unit/integration test coverage across every module, add `wrangler deploy --dry-run` build verification, and enable Gitea Actions CI.
- **Audit IDs:** `F-08`
- **EXACT SCOPE LOCK:**
  - **Allowed Files:** `package.json`, `vitest.config.ts` (if needed), `tests/**`, `.gitea/workflows/ci.yml`, `notes/production-plan/*`, `project/**`
  - **Strictly Untouched:** `src/**`, `schema.sql`, `wrangler.toml`, `docs/**`
- **Implementation Steps:**
  1. Install `vitest` as a devDependency and add `"test": "vitest run"` and `"build:check": "wrangler deploy --dry-run"` to `package.json`.
  2. Write comprehensive tests in `tests/`:
     - `tests/crypto.test.ts` (AES-GCM encrypt/decrypt, tamper failure, `constantTimeEqual`, `redactSensitiveText`)
     - `tests/transport.test.ts` (SSRF IPv4/IPv6/hex-mapped/CGNAT/multicast/redirect tests)
     - `tests/r2.test.ts` (threshold, traversal prevention, pagination, metadata, size limit)
     - `tests/d1.test.ts` (parameterized query mocks, `parseToolsCache`, `has_auth` projection)
     - `tests/server.test.ts` (all 5 meta-tools, auth preservation, error redaction)
     - `tests/index.test.ts` (`/health`, 404 on invalid secret, 500 on missing `SECRET_SLUG`, 413 on oversized body, security headers)
  3. Add `.gitea/workflows/ci.yml` running `npm ci`, `npm run typecheck`, and `npm test`.
- **Verification:** `npm run typecheck` and `npm test` both exit `0` with 100% passing tests.

---

## Phase-06: Complete `docs/` User Guides & Pre-Deploy Readiness
- **Objective:** Populate all placeholder user & operator documentation files under `docs/` with 100% verified, zero-guesswork instructions matching the final hardened codebase.
- **Audit IDs:** `F-09`, `F-10`
- **EXACT SCOPE LOCK:**
  - **Allowed Files:** `docs/**`, `notes/production-plan/*`, `project/**`
  - **Strictly Untouched:** `src/**`, `tests/**`, `schema.sql`, `package.json`, `wrangler.toml`
- **Implementation Steps:**
  1. Populate `docs/index.md` and `docs/getting-started/` (`index.md`, `system-requirements.md`, `installation.md`, `first-time-setup.md`, `deployment.md`).
  2. Populate `docs/guides/` (`index.md`, `gateway-overview.md`, `meta-tools.md`, `transport-and-storage.md`).
  3. Populate `docs/settings/` (`index.md`, `worker-configuration.md`) and `docs/workflows/index.md`.
  4. Populate `docs/help/` (`index.md`, `troubleshooting.md`, `faq.md`, `limitations.md`).
  5. Verify every `README.md` and `MANIFEST.md` across `docs/`, `notes/`, and `project/`.
- **Verification:** Cross-check every endpoint, parameter, env binding, and command in `docs/` against `src/`, `package.json`, and `wrangler.toml`.
