# CFP-Phase-05 — Pages/Provisioner Tests, Docs Sync & `BASELINE-04` Freeze Log

- **Phase ID:** `CFP-Phase-05`
- **Status:** `COMPLETED` (`2026-12-17`)
- **Audit Finding Resolved:** `CFP-F08`
- **Scope Lock Files Changed:**
  - `tests/cf-pages.test.ts` (new regression suite for Pages routing, D1 `admin_config` cold starts, `cf-build-pages.mjs`, and `cf-auto-setup.mjs` idempotency)
  - `README.md`, `docs/**` (`ARCHITECTURE.md`, `getting-started/deployment.md`, `getting-started/first-time-setup.md`, `settings/worker-configuration.md`, `help/troubleshooting.md`, `help/faq.md`)
  - `project/01`–`04`, `project/logs/*`, `project/modules/*`
  - `notes/BASELINE/04_CF_PAGES_AUTO_SETUP_BASELINE_FREEZE.md`, `notes/BASELINE/03_CONTROL_PANEL_BASELINE_FREEZE.md`, `notes/BASELINE/MANIFEST.md`, `notes/cf-pages-auto-setup-plan/{002,003,005}.md`
- **Strictly Untouched:** `src/**`, `server.ts`, `functions/**`, `scripts/**`, `package.json`, `wrangler.toml`, `schema.sql`

---

## Summary of Changes

1. **Automated Pages & Provisioner Regression Suite (`tests/cf-pages.test.ts`):**
   - Verified `functions/[[path]].ts` `onRequest` routing across `/health`, `/admin` (with `ADMIN_PANEL_CSP` and zero leaked secrets), browser `/` -> `/admin` (`302`), JSON `/` (`404`), wrong secret slug (`404`), and live MCP `initialize`.
   - Simulated serverless isolate cold starts via `vi.resetModules()` with persistent mock `D1Database`, proving `admin_config` retains PBKDF2 admin credentials across restarts, returns `setupRequired: false`, rejects duplicate setup (`409`), accepts login, and preserves `env.ADMIN_PASSWORD` priority #1.
   - Tested `scripts/cf-build-pages.mjs` (`buildPagesOutput`) verifying `_routes.json` / `.keep` creation and stale `index.html` deletion.
   - Tested `scripts/cf-auto-setup.mjs` (`runCloudflareAutoSetup`, `splitSqlStatements`): graceful skip without CF creds, token redaction on partial/auth errors, Build #1 resource creation (`D1`, `schema.sql`, `R2`, `secret_text` sync, secret-free `wrangler.pages.toml`), Rebuild #2 full reuse (`0` `POST` create / `0` `PATCH` calls, existing secrets untouched), and legacy `PRAGMA table_info` missing-column `ALTER TABLE` upgrades.
2. **Documentation & Baseline Freeze (`BASELINE-04`):**
   - Synchronized `README.md`, `docs/`, and `project/` (`01`–`04`, logs, modules, manifests).
   - Marked `BASELINE-04` (`notes/BASELINE/04_CF_PAGES_AUTO_SETUP_BASELINE_FREEZE.md`) as active canonical baseline (`5 / 5` `CFP-Phase` initiative complete, `9 / 9` test files, `66 / 66` tests).
