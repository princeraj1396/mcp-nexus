# Phase 4 Plan & Log — Core Security & Storage Modules

- **Date:** 2026-12-17
- **Status:** Completed
- **Scope:** Implement `src/utils/crypto.ts`, `src/storage/d1.ts`, and `src/storage/r2.ts` using Web Standard APIs and Cloudflare D1/R2 bindings. No proxy or server logic written.

## Implemented Changes
1. **`src/utils/crypto.ts`**: Implemented `encryptSecret`, `decryptSecret` (SHA-256 derived 256-bit AES-GCM key, 12-byte random IV, `<base64_iv>:<base64_ciphertext>` format), and `constantTimeEqual` (non-short-circuiting XOR comparison over UTF-8 bytes).
2. **`src/storage/d1.ts`**: Implemented parameterized D1 helpers `upsertMcpServer`, `getMcpServerByAlias`, `listMcpServers` (redacting `encrypted_auth` in SQL and safely parsing `tools_cache`), `deleteMcpServer`, and error-safe `logToolExecution`.
3. **`src/storage/r2.ts`**: Exported `LARGE_OUTPUT_THRESHOLD = 15000`, `offloadLargeOutputIfNeeded` (sanitized `outputs/<ts>-<alias>-<tool>.txt` key + 2,000-char preview summary), and `readR2Output` (path traversal validation + clamped offset/limit pagination).

## Verification
- `npm run typecheck` (`tsc --noEmit`) passed with exit code 0 and zero errors.
