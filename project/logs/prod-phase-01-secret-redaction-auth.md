# Production Phase-01 Log — Secret Redaction & Safe Credential Lifecycle

- **Date:** 2026-12-17
- **Commit SHA:** `a0929900e8ce1db052bc556d4f1625ed51be2647` (`a092990`)
- **Audit IDs Resolved:** `F-01` (HIGH), `F-03` (HIGH), `EH-01`
- **Status:** `COMPLETED`

## Exact Code Changes (Scope Locked)
1. **`src/utils/crypto.ts`**:
   - Added `redactSensitiveText(input: string, secrets?: ReadonlyArray<string | undefined | null>): string`.
   - Performs longest-first literal replacement for any secret >= 4 chars, plus regex redaction for `Bearer`/`Basic`/`Token` credentials and `Authorization` header/JSON fields.
2. **`src/server.ts`**:
   - Added `getSafeErrorMessage(error, secrets)` wrapping `redactSensitiveText`.
   - Applied redaction to error returns in all 5 meta-tools (`connect_mcp`, `list_mcps`, `call_tool`, `disconnect_mcp`, `read_r2_output`), D1 `execution_logs.error_message`, and `call_tool` remote `isError` payloads **before** `offloadLargeOutputIfNeeded(...)` (preventing unredacted error secrets from ever reaching R2).
   - Added optional `clearAuth: z.boolean().optional().default(false)` to `connect_mcp`. When `authHeader` is omitted and `clearAuth` is `false`, `connect_mcp` looks up the existing alias via `getMcpServerByAlias`, decrypts its stored credential in memory for discovery, and preserves `encrypted_auth` on upsert.
3. **`src/index.ts`** (`app.onError` only):
   - Replaced raw `console.error(..., error)` with redacted message logging via `redactSensitiveText`.

## Scope-Lock & Verification Proof
- **Modified Code Files:** `src/utils/crypto.ts`, `src/server.ts`, `src/index.ts` (zero changes to `src/proxy/*`, `src/storage/*`, `src/types.ts`, `schema.sql`, `wrangler.toml`, `package.json`, or `docs/**`).
- **Verification:** `npm run typecheck` (`tsc --noEmit`) passed with exit code `0`; `connect_mcp` Zod v4 schema verified via `toJsonSchemaCompat`.
