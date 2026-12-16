# Production Phase-04 Log — Context-Safe `list_mcps` Filtering & Shared Version Constant

- **Date:** 2026-12-17
- **Commit SHA:** `266632082d8d1f8d900af64a83d50099ab2d60c4` (`2666320`)
- **Audit IDs Resolved:** `F-07` (LOW), `F-10` (LOW — version duplication), `EH-06`
- **Status:** `COMPLETED`

## Exact Code Changes (Scope Locked)
1. **`src/types.ts`**:
   - Exported `export const APP_VERSION = "1.0.0";`.
2. **`src/proxy/transport.ts`** *(version import only)*:
   - Imported `APP_VERSION` from `../types` and replaced hardcoded `"1.0.0"` in `CLIENT_INFO`.
3. **`src/server.ts`**:
   - Imported `APP_VERSION` from `./types` and replaced hardcoded `"1.0.0"` in `new McpServer(...)`.
   - Added backward-compatible optional inputs to `list_mcps`:
     - `alias?: string` (1–64 chars) to filter to a single connected server, returning a clear `isError: true` message (`EH-06`) if the alias does not exist.
     - `includeSchemas?: boolean` (default `true`) to allow compact mode (`false`) omitting full JSON `inputSchema` payloads.
   - Extracted local `formatServerSection` helper during post-patch self-audit to eliminate formatting duplication between single-alias and full-list branches.

## Scope-Lock & Verification Proof
- **Modified Code Files:** `src/types.ts`, `src/server.ts`, `src/proxy/transport.ts` (zero changes to `src/index.ts`, `src/storage/*`, `src/utils/crypto.ts`, `schema.sql`, `wrangler.toml`, `package.json`, or `docs/**`).
- **Verification:** `npm run typecheck` (`tsc --noEmit`) passed with exit code `0`; `list_mcps` Zod v4 input schema verified cleanly via `toJsonSchemaCompat`.
