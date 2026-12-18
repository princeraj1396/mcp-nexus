# project/modules/ — Manifest

Index of all module and code-anatomy documents under `project/modules/`.

| Path | Type | Phase | Description |
| --- | --- | --- | --- |
| `README.md` | File | Setup | Purpose and update rules for `project/modules/` |
| `MANIFEST.md` | File | Setup | Inventory of module documentation files |
| `phase-03-config-schema-types.md` | File | Phase 3 | Internal breakdown of `package.json`, `tsconfig.json`, `wrangler.toml`, `schema.sql`, and `src/types.ts` |
| `phase-04-security-storage.md` | File | Phase 4 | Internal breakdown of `src/utils/crypto.ts`, `src/storage/d1.ts`, and `src/storage/r2.ts` |
| `phase-05-proxy-transport.md` | File | Phase 5 | Internal breakdown of `src/proxy/transport.ts` and `src/proxy/client.ts` |
| `phase-06-server-gateway.md` | File | Phase 6 | Internal breakdown of `src/server.ts` and `src/index.ts` |
| `cp-phase-01-schema-types-storage.md` | File | CP-Phase-01 | Internal breakdown of extended `schema.sql`, `src/types.ts`, and `src/storage/d1.ts` |
| `cp-phase-02-admin-auth-session.md` | File | CP-Phase-02 | Internal breakdown of `src/admin/auth.ts` and HMAC/PBKDF2 extensions in `src/utils/crypto.ts` |
| `cp-phase-03-multi-auth-oauth.md` | File | CP-Phase-03 | Internal breakdown of `src/proxy/oauth.ts` and multi-auth record wrappers in `src/proxy/client.ts` |
| `cp-phase-04-agent-meta-tools.md` | File | CP-Phase-04 | Internal breakdown of extended 6 meta-tools in `src/server.ts` and D1 `auth_type` consistency updates |
| `cp-phase-05-admin-rest-api.md` | File | CP-Phase-05 | Internal breakdown of Admin REST Control API endpoints and `/api/oauth/callback` in `src/admin/routes.ts` |
| `cp-phase-06-web-control-panel-ui.md` | File | CP-Phase-06 | Internal anatomy of self-contained `/admin` Web Control Panel UI (`src/admin/ui.ts`) and root/admin routes in `src/index.ts` |
| `cp-phase-07-persistence-tests.md` | File | CP-Phase-07 | Internal breakdown of atomic JSON snapshot persistence in `server.ts` and `tests/{oauth,admin,server,index}.test.ts` |
| `cfp-phase-01-durable-d1-admin-auth.md` | File | CFP-Phase-01 | Internal breakdown of `admin_config` table, `getAdminConfig`/`saveAdminConfigIfEmpty`, and D1-backed auth lookup |
| `cfp-phase-02-pages-adapter-static.md` | File | CFP-Phase-02 | Internal breakdown of `functions/[[path]].ts` and `scripts/cf-build-pages.mjs` Pages static isolation |
| `cfp-phase-03-cf-auto-setup.md` | File | CFP-Phase-03 | Internal breakdown of `runCloudflareAutoSetup`, D1/R2 get-or-create, and secret-preserving sync in `scripts/cf-auto-setup.mjs` |
| `cfp-phase-04-scripts-env-config.md` | File | CFP-Phase-04 | Internal breakdown of `cf:setup`, `build:pages`, `deploy:pages` scripts and Cloudflare env templates |
| `cfp-phase-05-tests-docs.md` | File | CFP-Phase-05 | Internal breakdown of `tests/cf-pages.test.ts` cold-start D1 auth and idempotent Cloudflare Pages auto-setup tests |
| `pfr-phase-01-pages-deploy-autosetup.md` | File | PFR-Phase-01 | Internal breakdown of `scripts/cf-deploy-pages.mjs` and `scripts/cf-auto-setup.mjs` Pages API/URL/key-guard fixes |
| `pfr-phase-02-runtime-guards-snapshot.md` | File | PFR-Phase-02 | Internal breakdown of unbound `DB`/`STORAGE` guards in `src/admin/routes.ts` & `src/server.ts`, plus `adminConfig` snapshot persistence in `server.ts` |
| `pfr-phase-03-tests-docs.md` | File | PFR-Phase-03 | Internal breakdown of `tests/cf-pages.test.ts` (`9` tests covering `PFR-Phase-01..02`) and synced `docs/` + API contracts |
| `pfr-patch-01-admin-redirect-bindings.md` | File | PFR-Patch-01 | Internal breakdown of `areBindingsPending`/`isAdminSetupPending` (`src/admin/auth.ts`), `#unconfigured-retry-btn` (`src/admin/ui.ts`), `/admin/` + browser setup redirects (`src/index.ts`), and regression test (`tests/cf-pages.test.ts`) |
| `mah-phase-01-oauth-concurrency.md` | File | MAH-Phase-01 | Internal breakdown of `inFlightOAuthRefreshes`, `tryReadRotatedBundleFromD1`, `forceRefresh` (`src/proxy/oauth.ts`), and `401` retry wrappers (`src/proxy/client.ts`) |
| `mah-phase-02-transport-retry.md` | File | MAH-Phase-02 | Internal breakdown of `parseRetryAfterSeconds`, `formatUpstreamHttpError`, `429`/`5xx` transport guards (`src/proxy/transport.ts`), and read-only discovery retry (`src/proxy/client.ts`) |
| `mah-phase-03-agent-context-audit.md` | File | MAH-Phase-03 | Internal breakdown of opt-in `McpAgentContext`, `agent_name` migration + D1 fallback, `call_tool` `401` wiring, `/api/admin/logs?agent=`, and Logs badge UI |
| `mah-phase-04-tests-docs.md` | File | MAH-Phase-04 | Internal breakdown of 78-test regression suite across 9 test files, full docs sync, and BASELINE-07 freeze |
| `uip-phase-01-dual-theme.md` | File | UIP-Phase-01 | Internal breakdown of Dual-Theme CSS tokens, Sun/Moon theme engine, and branded SVG icons in `src/admin/ui.ts` |
| `uip-phase-02-gateway-kpi.md` | File | UIP-Phase-02 | Internal breakdown of Master Gateway Hub, animated copy feedback engine, and 4-card KPI metric grid in `src/admin/ui.ts` |
| `uip-phase-03-grid-badges.md` | File | UIP-Phase-03 | Internal breakdown of Server Data Grid layout, semantic status chips, group tags, transport badges, and action hierarchy in `src/admin/ui.ts` |
| `uip-phase-04-modals-drawer.md` | File | UIP-Phase-04 | Internal breakdown of modal dialog transitions, section headers, slide-over drawer blur, schema preformatting & quick-copy actions in `src/admin/ui.ts` |
| `uip-phase-05-mobile-a11y.md` | File | UIP-Phase-05 | Internal breakdown of mobile touch targets, focus-visible states, keyboard event listeners, and responsive breakpoints in `src/admin/ui.ts` |
