# Module Breakdown — `PFR-Phase-02` (`src/admin/routes.ts`, `src/server.ts`, `server.ts`)

- **Phase:** `PFR-Phase-02`
- **Last Updated:** `2026-12-17`
- **Zero Node Built-ins Policy:** Verified clean across `src/` and `functions/`.

---

## 1. `src/admin/routes.ts`

- **`UNBOUND_DB_MESSAGE` / `UNBOUND_R2_MESSAGE`:** Operator-friendly status text explaining that Cloudflare Pages Build #1 requires a Retry deployment to attach newly created D1/R2 bindings.
- **`router.use("/api/admin/*", async (c, next) => ...)` (registered immediately after `requireAdminSession`):** Ensures unauthenticated traffic still gets `401 Unauthorized` / `403`, while authenticated requests to any D1-backed endpoint (`overview`, `servers`, `oauth/start`, `logs`) return HTTP `503` JSON `{ error, code: "UNBOUND_D1" }` if `c.env?.DB` is absent. Skips `/api/admin/r2` so R2 inspection checks `STORAGE` independently.
- **`GET /api/admin/r2`:** Checks `!c.env?.STORAGE` and returns HTTP `503` JSON `{ error, code: "UNBOUND_R2" }`.
- **`GET /api/oauth/callback`:** After `getAuthenticatedSession(c)` (`401`), checks `!c.env?.DB` and returns `503` CSP-locked HTML (`Database Binding Unavailable`) prior to calling `consumeOAuthState`.

---

## 2. `src/server.ts`

- **`requireDbBinding(env: Env): D1Database`:** Validates `env?.DB` inside MCP tool `try` blocks and throws a descriptive `Error` caught by each tool's structured `isError: true` formatter.
- **`requireStorageBinding(env: Env): R2Bucket`:** Validates `env?.STORAGE` when `call_tool` exceeds `LARGE_OUTPUT_THRESHOLD` (requiring R2 offload) and at entry of `read_r2_output`.
- **Safe `call_tool` Error Logging:** In `call_tool`'s `catch` branch, `logToolExecution` runs only when `env?.DB` is defined and is wrapped in an inner `try/catch` so an unavailable database never causes an unhandled exception while returning an `isError: true` tool payload.

---

## 3. `server.ts`

- **`LocalSnapshotState`:** Added optional `adminConfig?: AdminConfigRecord | null` alongside `version: 1`, `nextServerId`, `nextLogId`, `servers`, `logs`, and `r2`. Older v1 snapshots missing `adminConfig` deserialize seamlessly with `adminConfig: null`.
- **`initPersistence()`:** Parses and structurally validates `parsed.adminConfig` (`username`, `password_hash`) and exposes `flush: () => Promise<void>` on `PersistenceCoordinator`.
- **`createInMemoryD1()`:** Restores `adminConfig` from `initialState`, fires `onMutate?.()` inside `INSERT INTO admin_config` so first-run setup immediately triggers atomic snapshot persistence, and returns `getAdminConfig()`.
- **Exports & Startup Guard:** Exports `LocalSnapshotState`, `PersistenceCoordinator`, `initPersistence`, `createInMemoryD1`, `createInMemoryR2`, and `buildNodeEnv`, and guards `void start()` with `if (!process.env.VITEST)` so direct unit tests in Vitest do not bind port 3000.
