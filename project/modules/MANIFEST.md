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
