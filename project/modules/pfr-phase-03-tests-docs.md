# Module Breakdown — `PFR-Phase-03` (`tests/cf-pages.test.ts` & Synced Docs/Contracts)

- **Phase:** `PFR-Phase-03`
- **Last Updated:** `2026-12-17`

---

## 1. `tests/cf-pages.test.ts` (`9` Integration & Unit Tests)

1. Routes `/health`, `/admin`, browser `/`, JSON `/`, and `/:secret/mcp` via `functions/[[path]].ts`.
2. Persists first-run admin setup in D1 `admin_config` across simulated isolate cold starts (`vi.resetModules()`).
3. Generates `dist/_routes.json` and rejects/deletes `dist/index.html` via `scripts/cf-build-pages.mjs`.
4. Skips cleanly without CF credentials and redacts `CLOUDFLARE_API_TOKEN` on partial/auth failures.
5. Provisions D1 & R2 once on Build #1, preserves existing secrets and `compatibility_date`/`compatibility_flags` on Rebuild #2 without mutating API calls, and performs additive column migrations.
6. Verifies `inferProjectNameFromUrl` (production `.pages.dev`, 4-label preview hash URLs, `null` for custom domains) and `buildPagesDeployArgs` (`--config` excluded).
7. Verifies multi-page D1 list pagination (`total_pages: 2`), `nodejs_compat` non-destructive array merge, and cross-environment `ENCRYPTION_KEY` divergence rejection.
8. Verifies `503` JSON (`UNBOUND_D1` / `UNBOUND_R2`), `503` HTML OAuth callback, and structured `isError: true` MCP errors across all 6 meta-tools when `DB` or `STORAGE` are missing.
9. Verifies `server.ts` `buildNodeEnv` + `initPersistence` persists `adminConfig` across restarts while still loading legacy v1 snapshots cleanly.

---

## 2. Synchronized Operator Documentation (`docs/**` & `notes/cf-pages-auto-setup-plan/`)

- Updated `docs/getting-started/{index,system-requirements,installation}.md`, `docs/help/{index,faq,troubleshooting}.md`, and `notes/cf-pages-auto-setup-plan/006-CLOUDFLARE-PAGES-API-AND-CONTRACT.md` to eliminate obsolete Workers-only/zero-UI claims and outdated CLI/API references.
