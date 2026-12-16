# project/logs/ — Manifest

Index of all implementation and fix logs under `project/logs/`.

| Path | Type | Phase | Description |
| --- | --- | --- | --- |
| `README.md` | File | Setup | Purpose and update rules for `project/logs/` |
| `MANIFEST.md` | File | Setup | Inventory of all update/fix log files |
| `phase-03-config-schema-types.md` | File | Phase 3 | Phase 3 completion log for config, dependencies, schema, and `src/types.ts` |
| `phase-04-security-storage.md` | File | Phase 4 | Phase 4 completion log for `src/utils/crypto.ts`, `src/storage/d1.ts`, and `src/storage/r2.ts` |
| `phase-05-proxy-transport.md` | File | Phase 5 | Phase 5 completion log for `src/proxy/transport.ts` and `src/proxy/client.ts` |
| `phase-06-server-gateway.md` | File | Phase 6 | Phase 6 completion log for `src/server.ts` and `src/index.ts` |
| `audit-forensic-remediation.md` | File | Audit | Forensic audit remediation log for security, cleanup, and doc drift fixes |
| `prod-phase-01-secret-redaction-auth.md` | File | Prod Phase-01 | Secret redaction across errors/logs/R2 and safe credential preservation on `connect_mcp` reconnect |
| `prod-phase-02-proxy-ssrf-timeouts.md` | File | Prod Phase-02 | SSRF redirect guard, CGNAT/multicast IPv4 blocks, and bounded remote execution timeouts |
| `prod-phase-03-gateway-r2-hardening.md` | File | Prod Phase-03 | HTTP security headers, 1 MiB body-size cap, R2 customMetadata, and 10 MiB R2 read guard |
| `prod-phase-04-list-mcps-version.md` | File | Prod Phase-04 | Shared `APP_VERSION` constant and context-safe `list_mcps` filtering (`alias`, `includeSchemas`) |
| `prod-phase-05-tests-ci.md` | File | Prod Phase-05 | Automated Vitest suite (50 tests), `build:check` script, and Gitea Actions CI workflow |
| `prod-phase-06-docs-readiness.md` | File | Prod Phase-06 | Complete verified `docs/` user & operator guides (17 files) and final pre-deploy readiness |
