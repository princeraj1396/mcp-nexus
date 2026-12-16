# Production Phase-03 Log — HTTP Gateway Headers, Body Limits & R2 Memory Guard

- **Date:** 2026-12-17
- **Commit SHA:** `14967896e226ee5bdd98d32b71b6a7cddec1684c` (`1496789`)
- **Audit IDs Resolved:** `F-05` (MEDIUM), `F-06` (MEDIUM), `EH-04`, `EH-05`
- **Status:** `COMPLETED`

## Exact Code Changes (Scope Locked)
1. **`src/index.ts`**:
   - Added `MAX_REQUEST_BODY_BYTES = 1_048_576` (1 MiB) `Content-Length` check on `/:secret/*` *after* constant-time `SECRET_SLUG` validation, returning HTTP `413` `{ error: "Payload too large" }` before invoking MCP transport.
   - Added `applySecurityHeaders(response)` global middleware (`app.use("*", ...)`) and `app.onError` wrapper setting `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`, and `Cache-Control: no-store` (skipped when `Content-Type` includes `text/event-stream`).
   - Hardened `applySecurityHeaders` during post-patch self-audit with a null-body status check (`204`, `205`, `304`) so `new Response(...)` never throws on bodyless responses.
2. **`src/storage/r2.ts`**:
   - Added `export const MAX_R2_READ_BYTES = 10 * 1024 * 1024` (10 MiB).
   - Added `customMetadata: { alias: safeAlias, toolName: safeToolName, charLength: String(rawText.length) }` to `bucket.put(...)` in `offloadLargeOutputIfNeeded`.
   - Added `typeof object.size === "number" && object.size > MAX_R2_READ_BYTES` check in `readR2Output`, calling `void object.body?.cancel()` and throwing a descriptive size-limit error before `object.text()`.

## Scope-Lock & Verification Proof
- **Modified Code Files:** `src/index.ts`, `src/storage/r2.ts` (zero changes to `src/server.ts`, `src/proxy/*`, `src/storage/d1.ts`, `src/utils/crypto.ts`, `src/types.ts`, `schema.sql`, `wrangler.toml`, `package.json`, or `docs/**`).
- **Verification:** `npm run typecheck` (`tsc --noEmit`) passed with exit code `0`.
