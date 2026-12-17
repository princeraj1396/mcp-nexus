# CFP-Phase-02 — Cloudflare Pages Functions Adapter & Static Output Isolation

- **Phase ID:** `CFP-Phase-02`
- **Status:** `COMPLETED` (`2026-12-17`)
- **Audit Findings Resolved:** `CFP-F02`, `CFP-F03`
- **Scope Lock Files Changed:**
  - `functions/[[path]].ts` (new)
  - `scripts/cf-build-pages.mjs` (new)
  - `tsconfig.json`
  - `notes/cf-pages-auto-setup-plan/*`, `project/logs/*`, `project/modules/*`
- **Strictly Untouched:** `src/**`, `server.ts`, `schema.sql`, `package.json`, `wrangler.toml`, `tests/**`, `docs/**`

---

## Summary of Changes

1. **Pages Functions Catch-All Adapter (`functions/[[path]].ts`):**
   - Created `onRequest(context)` delegating cleanly to `app.fetch(context.request, context.env as Env, executionCtx)`.
   - Avoids `hono/cloudflare-pages` (which does not exist in `hono@5.0.3`), introduces zero Node.js built-ins, and avoids `@cloudflare/workers-types` clashes with Node `tsconfig.json`.
2. **Collision-Free Pages Static Output (`scripts/cf-build-pages.mjs`):**
   - Exports `buildPagesOutput({ outDir })` and CLI runner creating `dist/_routes.json` (`include: ["/*"]`, `exclude: []`) and `dist/.keep` while removing and verifying the absence of `dist/index.html` so `/` browser redirects and stealth `404` responses always run through Hono.
3. **Strict TypeScript Inclusion (`tsconfig.json`):**
   - Added `"functions/**/*.ts"` to `"include"`.

---

## Verification Proof

- `compile_applet`: PASS (`0` errors)
- `lint_applet` (`tsc --noEmit`): PASS (`0` errors)
- `node scripts/cf-build-pages.mjs`: PASS (`dist/_routes.json` created, `dist/index.html` absent)
- `npm test`: PASS (`8 / 8` files, `61 / 61` tests passed)
- Zero Node built-ins in `src/` & `functions/`: PASS
