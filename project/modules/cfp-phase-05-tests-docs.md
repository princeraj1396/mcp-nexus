# CFP-Phase-05 — Pages Tests, Documentation & `BASELINE-04` Freeze Anatomy

- **Phase:** `CFP-Phase-05`
- **Covered Files:** `tests/cf-pages.test.ts`, `README.md`, `docs/**`, `project/**`, `notes/BASELINE/04_CF_PAGES_AUTO_SETUP_BASELINE_FREEZE.md`

---

## 1. `tests/cf-pages.test.ts` (5 Test Cases)
1. **Pages Functions Adapter (`onRequest`):** Tests `/health`, `/admin` CSP + zero-secret rendering, HTML `/` `302` redirect vs JSON `404`, and constant-time `/:secret/mcp` `initialize`.
2. **Cold-Start D1 `admin_config` Durability:** Uses `vi.resetModules()` + persistent mock D1 to prove first-run `/api/admin/setup` survives isolate cold restarts, blocks duplicate `/api/admin/setup` (`409`), authenticates cold-start logins, and honors `env.ADMIN_PASSWORD` priority #1.
3. **Static Asset Isolation (`buildPagesOutput`):** Verifies `dist/_routes.json` (`include: ["/*"], exclude: []`), `dist/.keep`, and removal of any `index.html`.
4. **Credential Guard & Redaction (`runCloudflareAutoSetup`):** Verifies credential-free silent skip, partial-credential fail-fast, and `[REDACTED]` scrubbing on `403` errors.
5. **First-Build Create vs Rebuild Reuse + Legacy Upgrade:** Verifies Build #1 creates D1 + applies 8 DDL statements + creates R2 + patches missing `secret_text` keys + writes secret-free `wrangler.pages.toml`; Build #2 makes zero `POST`/`PATCH` mutating calls and keeps existing `SECRET_SLUG`, `ENCRYPTION_KEY`, and `ADMIN_PASSWORD` intact; and legacy tables trigger missing-column `ALTER TABLE` upgrades.
