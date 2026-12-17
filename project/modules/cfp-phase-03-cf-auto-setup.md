# CFP-Phase-03 — `scripts/cf-auto-setup.mjs` Internal Anatomy

- **Phase:** `CFP-Phase-03`
- **Covered Files:** `scripts/cf-auto-setup.mjs`, `.gitignore`

---

## Exported Functions & Flow (`scripts/cf-auto-setup.mjs`)

1. **`splitSqlStatements(sqlText: string): string[]`**
   - Strips leading `--` SQL comments and splits `schema.sql` into non-empty semicolon-terminated DDL queries.
2. **`runCloudflareAutoSetup(options?: { env, fetchImpl, cwd, logger, retryDelayMs })`**
   - **Guards:** Checks `CLOUDFLARE_API_TOKEN` & `CLOUDFLARE_ACCOUNT_ID` (returns `{ skipped: true }` when both absent; throws redacted error if only one provided).
   - **`ensureD1Database(client, d1Name)`:** `GET /d1/database?name=...` -> reuse `uuid` or `POST /d1/database`.
   - **`applyD1Schema(client, dbUuid, cwd)`:** Runs `schema.sql` + checks `PRAGMA table_info(mcp_servers)` to issue `ALTER TABLE` only for missing `CP-Phase-01` columns.
   - **`ensureR2Bucket(client, bucketName)`:** `GET /r2/buckets/<name>` -> reuse or `POST /r2/buckets` once (`409` re-check distinguishes own vs external account).
   - **`syncPagesProject(client, ...)`:** Fetches or creates Pages project, attaches missing/updated `DB` & `STORAGE` bindings, adds missing `SECRET_SLUG`, `ENCRYPTION_KEY`, and `ADMIN_PASSWORD` (`secret_text`) or `ALLOW_ADMIN_SETUP="true"` without overwriting existing keys, and omits `env_vars` from `PATCH` when unchanged.
   - **`writeWranglerPagesToml(...)`:** Emits secret-free git-ignored `wrangler.pages.toml` with `pages_build_output_dir = "dist"`.
