# notes/BASELINE/ — Manifest

Index of all files under `notes/BASELINE/`.

| Path | Type | Phase | Description |
| --- | --- | --- | --- |
| `README.md` | File | Setup | Purpose and rules for baseline freeze records |
| `MANIFEST.md` | File | Setup | Inventory of files in `notes/BASELINE/` |
| `00_BASELINE_FREEZE.md` | File | Baseline-00 | *(Archived)* Frozen pre-production baseline snapshot at commit `52ef25b` with audit reconciliation |
| `01_PRODUCTION_BASELINE_FREEZE.md` | File | Baseline-01 | *(Superseded)* Post-hardening `v1.0.0` Cloudflare Workers production baseline at commit `451c9bb` (`6/6` phases, `50/50` tests, full `docs/`) |
| `02_NODE_CONTROL_PANEL_PRE_UPDATE_BASELINE.md` | File | Baseline-02 | *(Superseded)* Pre-Control-Panel & Multi-Auth Node.js baseline (`50/50` tests, `tsc --noEmit` 0 errors, port `3000` verified) |
| `03_CONTROL_PANEL_BASELINE_FREEZE.md` | File | Baseline-03 | *(Superseded)* Control Panel (`/admin`), Groups, Multi-Auth OAuth 2.0, 6 Meta-Tools, Node persistence, `61/61` tests (`7/7` phases complete) |
| `04_CF_PAGES_AUTO_SETUP_BASELINE_FREEZE.md` | File | Baseline-04 | *(Superseded)* Durable D1 `admin_config`, Cloudflare Pages `functions/[[path]].ts`, idempotent D1/R2/Secrets provisioner, `66/66` tests (`5/5` `CFP` phases complete) |
| `05_CF_PAGES_READINESS_BASELINE_FREEZE.md` | File | Baseline-05 | *(Superseded)* Wrangler Pages deploy runner, preview `.pages.dev` & `nodejs_compat` auto-setup fixes, unbound `DB`/`STORAGE` `503`/`isError` guards, `server.ts` `adminConfig` persistence, synced docs, `70/70` tests (`3/3` `PFR` phases complete) |
| `06_MULTI_AGENT_PRE_UPGRADE_BASELINE_FREEZE.md` | File | Baseline-06 | *(Superseded)* Post-Build #1 QA patch (`PFR-Patch-01`: `/admin/` redirect, pending-bindings UI/session flag, any-URL browser setup redirect preserving API stealth), `9/9` suites (`71/71` tests), verified `wrangler@4.175.0` Pages build |
| `07_MULTI_AGENT_HARDENED_BASELINE_FREEZE.md` | File | Baseline-07 | *(Superseded)* Multi-Agent Hardening complete (`MAH-Phase-01..04`), single-flight OAuth refresh coalescing, 401 auto-retry, 429/5xx transport resilience, opt-in agent scoping, additive `execution_logs.agent_name`, full docs sync, `9/9` suites (`78/78` tests pass) |
| `08_UI_POLISH_PRE_UPGRADE_BASELINE_FREEZE.md` | File | Baseline-08 | *(Superseded)* Pre-UI-polish active baseline, full backend/multi-agent verified, 78/78 tests pass, CSP compliant |
| `09_UI_POLISH_COMPLETION_BASELINE_FREEZE.md` | File | Baseline-09 | *(Superseded)* UI Polish complete (`UIP-Phase-01..05`), Dual-Theme, Gateway Hub, KPI metrics, semantic chips, slide-over drawer quick-copy, mobile touch targets >= 44px, accessibility, full docs sync, 78/78 tests pass |
| `10_AI_IDENTITY_PRE_UPGRADE_BASELINE_FREEZE.md` | File | Baseline-10 | *(Superseded)* Post-UI-Compact developer-grade UI, Cloudflare Worker & Pages build verified (`wrangler deploy --dry-run`), `78/78` tests pass, pre-AI-Identity & Instructions upgrade anchor |
| `11_AI_IDENTITY_COMPLETION_BASELINE_FREEZE.md` | File | Baseline-11 | **ACTIVE CANONICAL BASELINE** — AI-Identity & Instructions complete (`AIID-Phase-01..05`), 5-char `short_id`, per-MCP & per-group AI instructions, Master Entry Instructions (`initialize.instructions` + `list_mcps`), full docs sync, `10/10` suites (`82/82` tests pass), `build:pages` PASS |
