# CFP-Phase-03 — Idempotent Cloudflare D1/R2 Provisioner & Secret Sync Log

- **Phase ID:** `CFP-Phase-03`
- **Status:** `COMPLETED` (`2026-12-17`)
- **Audit Findings Resolved:** `CFP-F04`, `CFP-F05`, `CFP-F06`
- **Scope Lock Files Changed:**
  - `scripts/cf-auto-setup.mjs` (new)
  - `.gitignore` (added `wrangler.pages.toml`)
  - `notes/cf-pages-auto-setup-plan/*`, `project/logs/*`, `project/modules/*`
- **Strictly Untouched:** `src/**`, `server.ts`, `schema.sql`, `functions/**`, `wrangler.toml`, `package.json`, `tests/**`, `docs/**`

---

## Summary of Changes

1. **Idempotent Cloudflare Auto-Provisioner (`scripts/cf-auto-setup.mjs`):**
   - **Credential Guard:** Skips silently (`exit 0`) when neither `CLOUDFLARE_API_TOKEN` nor `CLOUDFLARE_ACCOUNT_ID` is present; rejects partial credentials cleanly without echoing secret tokens; retries `429`/`5xx` once.
   - **D1 Get-or-Create & Column Upgrade:** Queries `GET /d1/database?name=...` and reuses existing UUID or creates via `POST /d1/database`; runs `schema.sql` statements plus `PRAGMA table_info(mcp_servers)` check for missing columns (`group_name`, `description`, `auth_type`, `encrypted_oauth_*`, `oauth_expires_at`).
   - **R2 Get-or-Create:** Checks `GET /r2/buckets/<name>` (`200` reuse, `404` -> `POST /r2/buckets`, `409` account ownership vs collision error).
   - **Pages Non-Overwrite Bindings & Secrets:** Attaches `DB` + `STORAGE` and seeds missing `SECRET_SLUG`, `ENCRYPTION_KEY` (CSPRNG `secret_text`), and `ADMIN_PASSWORD` or `ALLOW_ADMIN_SETUP=true` across `production`/`preview` without ever overwriting existing values or logging secrets. Skips `PATCH` if already synchronized.
   - **Worker Config Isolation:** Emits `wrangler.pages.toml` (git-ignored in `.gitignore`), keeping root `wrangler.toml` unmodified.

---

## Verification Proof

- `compile_applet`: PASS (`0` errors)
- `lint_applet` (`tsc --noEmit`): PASS (`0` errors)
- `node scripts/cf-auto-setup.mjs` (unset CF vars -> `exit 0` skip; partial creds -> `exit 1` redacted): PASS
- `npm test`: PASS (`8 / 8` files, `61 / 61` tests passed)
- Zero Node built-ins in `src/` & `functions/`: PASS
