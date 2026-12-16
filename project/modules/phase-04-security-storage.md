# Module Map — Phase 4 (Security & Storage Modules)

## `src/utils/crypto.ts`
Web Standard `crypto.subtle` & `crypto.getRandomValues` cryptography module (zero Node.js built-ins):
- **`encryptSecret(plaintext, encryptionKey)`**: Derives a 256-bit AES-GCM key via `SHA-256(encryptionKey)`, generates a fresh 12-byte random IV, encrypts UTF-8 plaintext, and returns `<base64_iv>:<base64_ciphertext>`.
- **`decryptSecret(encryptedPayload, encryptionKey)`**: Validates payload format and 12-byte IV length, derives the AES-GCM key, decrypts back to UTF-8, and throws descriptive secret-free errors on invalid format/key.
- **`constantTimeEqual(a, b)`**: Encodes both strings via `TextEncoder` and performs a non-short-circuiting XOR byte comparison for timing-safe `SECRET_SLUG` validation.

## `src/storage/d1.ts`
Parameterized Cloudflare D1 SQLite data-access layer (`env.DB`):
- **`upsertMcpServer(db, params)`**: Inserts or updates (`ON CONFLICT(alias) DO UPDATE`) `mcp_servers` with serialized `tools_cache`, `status = 'active'`, and `updated_at = datetime('now')`.
- **`getMcpServerByAlias(db, alias)`**: Fetches one active `McpServerRecord` by alias.
- **`listMcpServers(db)`**: Fetches active servers ordered by `alias ASC`, projects `has_auth` in SQL without ever reading `encrypted_auth`, and safely parses `tools_cache` into `CachedToolSchema[]`.
- **`deleteMcpServer(db, alias)`**: Deletes by alias and returns `true` when `meta.changes > 0`.
- **`logToolExecution(db, log)`**: Inserts audit rows into `execution_logs` inside a `try/catch` boundary so logging failures never crash tool execution.

## `src/storage/r2.ts`
Cloudflare R2 large-output offloading & paginated reader (`env.STORAGE`):
- **`LARGE_OUTPUT_THRESHOLD`**: `15000` characters.
- **`offloadLargeOutputIfNeeded(bucket, alias, toolName, rawText)`**: Returns inline text when `<= 15,000` chars; otherwise stores `rawText` under sanitized `outputs/<timestamp>-<alias>-<toolName>.txt` (`text/plain; charset=utf-8`) and returns a summary with a 2,000-character preview and `read_r2_output` call instructions.
- **`readR2Output(bucket, key, offset = 0, limit = 12000)`**: Enforces `outputs/` prefix and blocks `..` traversal, fetches from R2, clamps `offset` (`>= 0`) and `limit` (`1..15000`), and returns sliced content plus pagination metadata (`totalLength`, `returnedLength`, `hasMore`, `nextOffset`).
