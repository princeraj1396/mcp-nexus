# PFR-Phase-01 — Cloudflare Pages Deploy & Auto-Setup Hardening Log

- **Phase ID:** `PFR-Phase-01`
- **Status:** `COMPLETED` (`2026-12-17`)
- **Bugs Fixed:** `BUG-CFP-01`, `BUG-CFP-02`, `BUG-CFP-03` (`3A`, `3B`, `3C`)
- **Files Changed:**
  - `package.json` (added `"wrangler": "^4.175.0"` to `devDependencies`; updated `deploy:pages` to `npm run build:pages && node scripts/cf-deploy-pages.mjs`)
  - `scripts/cf-deploy-pages.mjs` (new safe Pages deployer using `--project-name` and optional `--branch`, without forbidden `--config`)
  - `scripts/cf-auto-setup.mjs` (fixed preview `.pages.dev` URL project inference, D1 pagination loop, `compatibility_date`/`nodejs_compat` sync, and cross-env `ENCRYPTION_KEY` divergence guard)
  - `tests/cf-pages.test.ts` (6-line mock `PATCH` fidelity adjustment so simulated Cloudflare `pagesProject` stores `compatibility_date` and `compatibility_flags` identically to Cloudflare Pages REST API v4)
  - `project/logs/*`, `project/modules/*`, `notes/cf-pages-readiness-audit/003-PHASE-COMPLETION-LOG.md`
- **Strictly Untouched:** All `src/**`, `functions/**`, `scripts/cf-build-pages.mjs`, `server.ts`, `schema.sql`, `wrangler.toml`, `tsconfig.json`, `docs/**`.

---

## Summary of Changes & Impact

1. **`BUG-CFP-01` Fixed (`package.json` + `scripts/cf-deploy-pages.mjs`):**
   - Eliminated `--config wrangler.pages.toml` from `deploy:pages`, which caused `wrangler@4.175.0` to throw `FatalError: Pages does not support custom paths for the Wrangler configuration file`.
   - Added `scripts/cf-deploy-pages.mjs` (`buildPagesDeployArgs`, `runPagesDeploy`) spawning `wrangler pages deploy dist --project-name <name> [--branch <branch>]` safely with `shell: false`.
   - Declared `"wrangler": "^4.175.0"` in `devDependencies` so fresh installs/CI runners have `wrangler` available locally.
2. **`BUG-CFP-02` Fixed (`scripts/cf-auto-setup.mjs`):**
   - `syncPagesProject` now configures `compatibility_date` (default `"2025-03-01"` when missing) and merges `"nodejs_compat"` into existing `compatibility_flags` across `production` and `preview` without dropping operator-configured flags.
3. **`BUG-CFP-03` Fixed (`scripts/cf-auto-setup.mjs`):**
   - Fixed `inferProjectNameFromUrl` for Cloudflare preview URLs (`https://<hash>.<project>.pages.dev` -> `<project>` instead of `<hash>`), and ignored custom domains so fallback goes cleanly to `wrangler.toml` / `"mcp-nexus"`.
   - Added `result_info.total_pages` pagination in `ensureD1Database` so accounts with >100 matching D1 databases never miss an existing DB.
   - Added a cross-environment `ENCRYPTION_KEY` divergence guard when `production` and `preview` share the same D1 UUID (`dbUuid`) and one env has a redacted key while the sibling lacks it.

---

## Verification Proof (Post-Edit)

- `compile_applet`: PASS (`0` errors)
- `lint_applet` (`tsc --noEmit`): PASS (`0` errors)
- `npm run build:pages`: PASS (`[cf-auto-setup]` clean skip, `dist/_routes.json` generated without `dist/index.html`, `tsc --noEmit` `0` errors)
- `npm test`: PASS (`9 / 9` test files, `66 / 66` tests passed)
- CLI Smoke Check (`inferProjectNameFromUrl`, `resolvePagesProjectName`, `buildPagesDeployArgs`): PASS (`https://6b3e1f2a.mcp-nexus.pages.dev` -> `mcp-nexus`; args `['pages', 'deploy', 'dist', '--project-name', 'mcp-nexus', '--branch', 'main']`)
