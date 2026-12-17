# PFR-Phase-01 — `scripts/cf-deploy-pages.mjs` & Updated `scripts/cf-auto-setup.mjs` Internal Anatomy

- **Phase:** `PFR-Phase-01`
- **Covered Files:** `package.json`, `scripts/cf-deploy-pages.mjs`, `scripts/cf-auto-setup.mjs`

---

## 1. `scripts/cf-deploy-pages.mjs`

1. **`buildPagesDeployArgs({ projectName, outDir, branch })`:**
   - Constructs clean `wrangler pages deploy` arguments (`["pages", "deploy", outDir, "--project-name", projectName]`, appending `["--branch", branch]` if set) without passing unsupported `--config` or `--env` flags.
2. **`resolveWranglerCommand(cwd)` & `runPagesDeploy(options)`:**
   - Prefers local `./node_modules/.bin/wrangler` (declared in `package.json` `devDependencies`) and falls back to `npx --no-install wrangler`.
   - Resolves `projectName` via shared `resolvePagesProjectName({ env, cwd })` and spawns Wrangler cleanly (`shell: false`, `stdio: "inherit"`).

---

## 2. `scripts/cf-auto-setup.mjs` Enhancements

1. **`inferProjectNameFromUrl(rawUrl)` & `resolvePagesProjectName({ env, cwd })`:**
   - Parses `.pages.dev` hostnames accurately: `3` labels (`<project>.pages.dev`) -> `labels[0]`; `4+` labels (`<hash>.<project>.pages.dev`) -> `labels[labels.length - 3]`; non-`.pages.dev` custom domains return `null`.
2. **`ensureD1Database(client, d1Name)`:**
   - Loops `&page=1..total_pages` until an exact `db.name === d1Name` match is found or all pages are exhausted.
3. **`syncPagesProject(...)`:**
   - Preserves existing user `compatibility_date` or applies `DEFAULT_COMPATIBILITY_DATE = "2025-03-01"`.
   - Merges `REQUIRED_COMPATIBILITY_FLAG = "nodejs_compat"` into `compatibility_flags` without removing existing flags.
   - Fails fast with an actionable error if `production` and `preview` share the same D1 UUID (`dbUuid`) while one environment holds a redacted `ENCRYPTION_KEY` and the sibling omits it without an explicit `env.ENCRYPTION_KEY`.
