# 001 — Production-Readiness Forensic Audit Report (`mcp-nexus`)

- **Audit Date:** 2026-12-17
- **Audited Baseline Commit:** `52ef25b8829b355ab0ef8e4c95509e9a8730ceec` (`main`)
- **Baseline Reference:** `notes/BASELINE/00_BASELINE_FREEZE.md`
- **Audit Scope:** Every source file in `src/`, `package.json`, `wrangler.toml`, `schema.sql`, and `docs/`.

> **Note:** Previous audit findings from commits `dfd82be` and `52ef25b` (IPv6 hex-mapped SSRF, R2 percent-encoding traversal, MCP transport close, `resource.text` serialization, and doc drift) are already verified as fixed in Baseline `52ef25b`. This report documents **all remaining production-readiness bugs, security gaps, reliability hazards, and operational gaps** with exact file paths, line numbers, verbatim code proofs, and patch references.

---

## Executive Summary of Findings

| ID | Severity | Category | Affected File(s) | Target Phase |
| --- | --- | --- | --- | --- |
| `F-01` | **HIGH** | Secret Redaction / Info Leak | `src/server.ts`, `src/index.ts`, `src/utils/crypto.ts` | `Phase-01` |
| `F-02` | **HIGH** | Reliability / Missing Tool Timeouts | `src/proxy/client.ts` | `Phase-02` |
| `F-03` | **HIGH** | Auth Lifecycle Bug (`connect_mcp` wipes auth) | `src/server.ts`, `src/storage/d1.ts` | `Phase-01` |
| `F-04` | **HIGH** | SSRF Redirect Bypass & Missing IPv4 Ranges | `src/proxy/transport.ts` | `Phase-02` |
| `F-05` | **MEDIUM** | Missing Security Headers & Body Size Guard | `src/index.ts` | `Phase-03` |
| `F-06` | **MEDIUM** | Unbounded R2 `object.text()` Memory Load | `src/storage/r2.ts` | `Phase-03` |
| `F-07` | **MEDIUM** | Unbounded `list_mcps` Context Bloat | `src/server.ts` | `Phase-04` |
| `F-08` | **MEDIUM** | Zero Automated Tests & No CI Workflow | `package.json`, `tests/`, `.gitea/workflows/` | `Phase-05` |
| `F-09` | **MEDIUM** | Placeholder User Documentation (`docs/`) | `docs/**` | `Phase-06` |
| `F-10` | **LOW** | Duplicated Version Strings & Deploy Placeholders | `src/server.ts`, `src/proxy/transport.ts`, `src/types.ts`, `wrangler.toml` | `Phase-04` / `Phase-06` |

---

## Detailed Forensic Findings & Code Patch References

### F-01 [HIGH] — Unredacted Error Messages May Leak Auth Tokens or `SECRET_SLUG`
- **Files & Lines:**
  - `src/server.ts:17-22`, `src/server.ts:117-127`, `src/server.ts:261-294`
  - `src/index.ts:83-86`
- **Code Block Proof (`src/server.ts:261-294`):**
```ts
        await logToolExecution(env.DB, {
          alias,
          tool_name: toolName,
          status: result.isError ? "error" : "success",
          duration_ms: Date.now() - startTime,
          r2_output_key: offloadResult.offloaded ? offloadResult.key : null,
          error_message: result.isError ? responseText.slice(0, 500) : null,
        });
...
      } catch (error) {
        const message = getErrorMessage(error);
        await logToolExecution(env.DB, {
          alias,
          tool_name: toolName,
          status: "error",
          duration_ms: Date.now() - startTime,
          r2_output_key: null,
          error_message: message.slice(0, 500),
        });
```
- **Root Cause & Production Impact:** If a remote MCP server echoes back an `Authorization` header (e.g., `Bearer sk-...` or `Basic ...`) in a 401/500 error body, or if an internal error string contains `env.SECRET_SLUG` / `decryptedAuth`, that secret is returned verbatim to the caller AND persisted in plaintext inside `execution_logs.error_message` in D1. This violates `AGENTS.md` Security Rules 1 & 2.
- **Exact Code Patch Reference:**
  1. Add `redactSensitiveText(input: string, secrets?: Array<string | undefined | null>): string` in `src/utils/crypto.ts` that replaces any exact secret values (`SECRET_SLUG`, `decryptedAuth`, `ENCRYPTION_KEY`) and regex-redacts `Bearer <token>` / `Basic <token>` patterns with `[REDACTED]`.
  2. Wrap all error messages in `src/server.ts` (`connect_mcp`, `call_tool`, `list_mcps`, `disconnect_mcp`, `read_r2_output`) and `app.onError` in `src/index.ts` through `redactSensitiveText(...)`.
- **Phase & Scope Lock:** `Phase-01` — Allowed: `src/utils/crypto.ts`, `src/server.ts`, `src/index.ts` (`app.onError` only). Untouched: `src/proxy/*`, `src/storage/*`, `src/types.ts`, `schema.sql`.

---

### F-02 [HIGH] — No Execution Timeout on `client.listTools()` and `client.callTool()`
- **Files & Lines:**
  - `src/proxy/client.ts:67-68`
  - `src/proxy/client.ts:101-106`
- **Code Block Proof (`src/proxy/client.ts:67-69` & `101-106`):**
```ts
  try {
    const response = await client.listTools();
```
```ts
  try {
    const result = await client.callTool({
      name: params.toolName,
      arguments: params.args ?? {},
    });
```
- **Root Cause & Production Impact:** `CONNECTION_TIMEOUT_MS = 12_000` in `src/proxy/transport.ts:16` only guards `client.connect(transport)`. If a remote MCP server completes the handshake and then hangs during `listTools()` or `callTool()`, the Cloudflare Worker hangs until Cloudflare terminates the isolate (HTTP 524/502), skipping `finally { await cleanup(); }` and `logToolExecution(...)`.
- **Exact Code Patch Reference:**
  - Add a reusable `withTimeout<T>(promise: Promise<T>, timeoutMs: number, label: string): Promise<T>` helper in `src/proxy/client.ts` with `clearTimeout` in `finally`.
  - Apply `LIST_TOOLS_TIMEOUT_MS = 15_000` to `client.listTools()` and `TOOL_CALL_TIMEOUT_MS = 25_000` to `client.callTool(...)`.
- **Phase & Scope Lock:** `Phase-02` — Allowed: `src/proxy/client.ts`, `src/proxy/transport.ts`. Untouched: `src/index.ts`, `src/server.ts`, `src/storage/*`, `src/utils/crypto.ts`.

---

### F-03 [HIGH] — Reconnecting an Existing Alias Without `authHeader` Silently Erases Stored Credentials
- **Files & Lines:**
  - `src/server.ts:70-93`
  - `src/storage/d1.ts:67-73`
- **Code Block Proof (`src/server.ts:72-93`):**
```ts
        const trimmedAuth = authHeader?.trim();
        const hasAuth = Boolean(trimmedAuth && trimmedAuth.length > 0);
        const encryptionKey = hasAuth ? requireEncryptionKey(env) : null;

        const { tools, resolvedTransport } = await discoverRemoteMcp(
          url,
          hasAuth ? trimmedAuth : undefined,
          transport,
        );

        const encryptedAuth =
          hasAuth && trimmedAuth && encryptionKey
            ? await encryptSecret(trimmedAuth, encryptionKey)
            : null;

        await upsertMcpServer(env.DB, {
          alias,
          url,
          transportType: resolvedTransport,
          encryptedAuth,
          toolsCache: tools,
        });
```
- **Root Cause & Production Impact:** When re-running `connect_mcp` to refresh tool schemas for an already-connected authenticated server (without re-pasting the secret `authHeader` into chat), `hasAuth` is `false`: discovery fails against auth-protected endpoints OR (for partially public endpoints) `encrypted_auth` is silently overwritten with `NULL` in D1.
- **Exact Code Patch Reference:**
  - Add an optional `clearAuth: z.boolean().optional().default(false)` parameter to `connect_mcp` in `src/server.ts`.
  - When `authHeader` is omitted and `clearAuth` is `false`, look up the existing record via `getMcpServerByAlias(env.DB, alias)`: if an existing `encrypted_auth` exists, decrypt it in memory for `discoverRemoteMcp(...)` and preserve the existing `encrypted_auth` on `upsertMcpServer(...)` (or explicitly clear it only when `clearAuth: true`).
- **Phase & Scope Lock:** `Phase-01` — Allowed: `src/utils/crypto.ts`, `src/server.ts`, `src/index.ts` (`app.onError` only). Untouched: `src/storage/d1.ts` (already supports passing preserved `encryptedAuth`), `src/proxy/*`, `src/storage/r2.ts`.

---

### F-04 [HIGH] — SSRF Redirect Bypass & Missing CGNAT / Multicast IPv4 Blocks
- **Files & Lines:**
  - `src/proxy/transport.ts:39-47`
  - `src/proxy/transport.ts:162-181`
- **Code Block Proof (`src/proxy/transport.ts:39-47` & `162-170`):**
```ts
  const [a, b] = octets;
  if (a === 10) return true; // 10.0.0.0/8
  if (a === 127) return true; // 127.0.0.0/8 (loopback)
  if (a === 0) return true; // 0.0.0.0/8
  if (a === 169 && b === 254) return true; // 169.254.0.0/16 (link-local / cloud metadata)
  if (a === 192 && b === 168) return true; // 192.168.0.0/16
  if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12

  return false;
```
```ts
  const authFetch: typeof fetch | undefined = authHeader
    ? (input, init) => {
        const headers = new Headers(init?.headers);
        if (!headers.has("Authorization")) {
          headers.set("Authorization", authHeader);
        }
        return fetch(input, { ...init, headers });
      }
    : undefined;
```
- **Root Cause & Production Impact:**
  1. `fetch(...)` defaults to `redirect: "follow"`. An external URL can return `302 Found` pointing to `http://169.254.169.254/...` or `http://127.0.0.1/...`, bypassing `validateRemoteMcpUrl` and potentially forwarding `Authorization` headers to a different origin.
  2. `isPrivateIpv4` does not block CGNAT (`100.64.0.0/10`) or Multicast/Reserved (`224.0.0.0/4`, `240.0.0.0/4`).
- **Exact Code Patch Reference:**
  1. Add `if (a === 100 && b >= 64 && b <= 127) return true;` (CGNAT) and `if (a >= 224) return true;` (multicast/reserved) in `isPrivateIpv4`.
  2. Replace `authFetch` with an always-on `createSafeFetch(origin: string, authHeader?: string)` wrapper that uses `redirect: "manual"`, validates any `301/302/303/307/308` `Location` header through `validateRemoteMcpUrl` (max 3 hops), and strips `Authorization` if a redirect changes origin.
- **Phase & Scope Lock:** `Phase-02` — Allowed: `src/proxy/transport.ts`, `src/proxy/client.ts`. Untouched: `src/index.ts`, `src/server.ts`, `src/storage/*`, `src/utils/crypto.ts`.

---

### F-05 [MEDIUM] — Missing Security Response Headers & Request Body Size Limit
- **Files & Lines:**
  - `src/index.ts:11-29`, `src/index.ts:31-76`
- **Code Block Proof (`src/index.ts:17-29`):**
```ts
app.use("/:secret/*", async (c, next) => {
  const configuredSecret = c.env.SECRET_SLUG;
  if (!configuredSecret || configuredSecret.trim().length === 0) {
    return c.json({ error: "Server misconfigured" }, 500);
  }

  const providedSecret = c.req.param("secret") ?? "";
  if (!constantTimeEqual(providedSecret, configuredSecret)) {
    return c.json({ error: "Not found" }, 404);
  }

  await next();
});
```
- **Root Cause & Production Impact:**
  1. Responses lack `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`, and `Cache-Control: no-store` (for non-SSE JSON responses), risking intermediary caching of sensitive MCP outputs.
  2. Incoming `POST /:secret/mcp` requests have no `Content-Length` / body size cap (e.g., 1 MB), allowing accidental or malicious huge payloads to exhaust Worker memory.
- **Exact Code Patch Reference:**
  - Add a lightweight middleware in `src/index.ts` setting `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`, and `Cache-Control: no-store` (preserving `text/event-stream` headers where applicable).
  - Reject requests with declared `Content-Length > 1_048_576` (1 MiB) with HTTP `413 Payload Too Large`.
- **Phase & Scope Lock:** `Phase-03` — Allowed: `src/index.ts`, `src/storage/r2.ts`. Untouched: `src/server.ts`, `src/proxy/*`, `src/storage/d1.ts`, `src/utils/crypto.ts`.

---

### F-06 [MEDIUM] — Unbounded `object.text()` Memory Load & Missing Metadata in R2
- **Files & Lines:**
  - `src/storage/r2.ts:62-66`
  - `src/storage/r2.ts:103-118`
- **Code Block Proof (`src/storage/r2.ts:103-118`):**
```ts
  const object = await bucket.get(key);
  if (object === null) {
    throw new Error(`R2 object not found for key "${key}".`);
  }

  const fullText = await object.text();
  const totalLength = fullText.length;
```
- **Root Cause & Production Impact:** Calling `await object.text()` loads the entire R2 object into the 128 MB Cloudflare Worker isolate heap on every `read_r2_output` call, even when only 12,000 characters are requested. Furthermore, `bucket.put(...)` stores no `customMetadata` (`alias`, `toolName`, `charLength`).
- **Exact Code Patch Reference:**
  1. Add `customMetadata: { alias: safeAlias, toolName: safeToolName, charLength: String(rawText.length) }` to `bucket.put(...)` in `src/storage/r2.ts`.
  2. Enforce a safe memory ceiling (`MAX_R2_READ_BYTES = 10 * 1024 * 1024`, i.e., 10 MiB) using `object.size` before calling `object.text()`, throwing a clear actionable error if exceeded (preventing Worker OOM crashes).
- **Phase & Scope Lock:** `Phase-03` — Allowed: `src/index.ts`, `src/storage/r2.ts`. Untouched: `src/server.ts`, `src/proxy/*`, `src/storage/d1.ts`, `src/utils/crypto.ts`.

---

### F-07 [MEDIUM] — Unbounded `list_mcps` Output Can Cause Agent Context Bloat
- **Files & Lines:**
  - `src/server.ts:132-185`
- **Code Block Proof (`src/server.ts:137` & `154-176`):**
```ts
      inputSchema: {},
...
        const sections = servers.map((srv) => {
          const toolEntries =
            srv.tools.length > 0
              ? srv.tools
                  .map((tool) =>
                    [
                      `  - ${tool.name}${tool.description ? `: ${tool.description}` : ""}`,
                      `    inputSchema: ${JSON.stringify(tool.inputSchema)}`,
                    ].join("\n"),
                  )
                  .join("\n")
              : "  (No cached tools)";
```
- **Root Cause & Production Impact:** Connecting 5–10 remote MCP servers can produce 100+ tools whose full JSON schemas exceed 50,000+ characters in a single `list_mcps` response, undermining `mcp-nexus`'s core goal of zero context bloat.
- **Exact Code Patch Reference:**
  - Add **backward-compatible optional inputs** to `list_mcps`:
    - `alias: z.string().min(1).optional()` (filter to a single server's full schemas)
    - `includeSchemas: z.boolean().optional().default(true)` (allow compact summary mode without full `inputSchema` JSON)
  - Existing calls with `{}` continue to work identically.
- **Phase & Scope Lock:** `Phase-04` — Allowed: `src/server.ts`, `src/types.ts`, `src/proxy/transport.ts` (version constant only). Untouched: `src/index.ts`, `src/storage/*`, `src/utils/crypto.ts`.

---

### F-08 [MEDIUM] — Zero Automated Tests, No Dry-Run Build Script & No CI Pipeline
- **Files & Lines:**
  - `package.json:5-11`
- **Code Block Proof (`package.json:5-11`):**
```json
  "scripts": {
    "dev": "wrangler dev",
    "deploy": "wrangler deploy",
    "typecheck": "tsc --noEmit",
    "db:init:local": "wrangler d1 execute mcp-nexus-db --local --file=./schema.sql",
    "db:init:remote": "wrangler d1 execute mcp-nexus-db --remote --file=./schema.sql"
  },
```
- **Root Cause & Production Impact:** No automated regression tests verify AES-GCM round-trips, SSRF IPv4/IPv6/redirect rules, R2 traversal prevention, D1 queries, or Hono secret-path routing. Regressions can slip in silently.
- **Exact Code Patch Reference:**
  - Add Vitest unit & integration test suite under `tests/` (`crypto.test.ts`, `transport.test.ts`, `r2.test.ts`, `d1.test.ts`, `server.test.ts`, `index.test.ts`), add `"test"` and `"build:check": "wrangler deploy --dry-run"` scripts to `package.json`, and add `.gitea/workflows/ci.yml`.
- **Phase & Scope Lock:** `Phase-05` — Allowed: `package.json`, `tests/**`, `.gitea/workflows/ci.yml`. Untouched: `src/**`, `schema.sql`, `wrangler.toml`.

---

### F-09 [MEDIUM] — User & Operator Guides Under `docs/` Are Empty Placeholders
- **Files & Lines:**
  - `docs/index.md:1`, `docs/guides/meta-tools.md:1`, and sibling files in `docs/getting-started/`, `docs/guides/`, `docs/help/`, `docs/settings/`, `docs/workflows/`.
- **Code Block Proof (`docs/guides/meta-tools.md:1`):**
```markdown
<!-- Complete A-Z reference for connect_mcp, list_mcps, call_tool, disconnect_mcp, and read_r2_output -->
```
- **Root Cause & Production Impact:** Violates `AGENTS.md` Rule 6.3 before public/production launch; operators lack verified setup, deployment, meta-tool, and troubleshooting guides.
- **Exact Code Patch Reference:** Populate all placeholder Markdown files in `docs/` strictly matching implemented code and verified commands.
- **Phase & Scope Lock:** `Phase-06` — Allowed: `docs/**`, `notes/**`, `project/**`. Untouched: `src/**`, `schema.sql`, `package.json`.

---

### F-10 [LOW] — Hardcoded Duplicate Version Strings & Pre-Deploy Placeholder ID
- **Files & Lines:**
  - `src/server.ts:36` (`version: "1.0.0"`)
  - `src/proxy/transport.ts:19` (`version: "1.0.0"`)
  - `wrangler.toml:13` (`database_id = "PLACEHOLDER_D1_DATABASE_ID"`)
- **Exact Code Patch Reference:**
  - Export `export const APP_VERSION = "1.0.0";` from `src/types.ts` (done in `Phase-04`) and import it in `src/server.ts` and `src/proxy/transport.ts`.
  - Keep `wrangler.toml:13` placeholder documented in `notes/production-plan/006-PRODUCTION-DEPLOYMENT-CHECKLIST.md` until the user provisions their Cloudflare D1 database.
