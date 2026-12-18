# notes/ — Manifest

Index of all subfolders and files under `notes/`.

| Path | Type | Phase | Description |
| --- | --- | --- | --- |
| `README.md` | File | Setup | Purpose, usage rules, and instructions for `notes/` |
| `MANIFEST.md` | File | Setup | Inventory of all subfolders and files in `notes/` |
| `BASELINE/` | Folder | Baseline | Baseline freeze snapshots and milestone checkpoints |
| `phases/` | Folder | Phases 3–6 | Pre-change plans, reports, and step/phase implementation logs |
| `production-plan/` | Folder | Pre-Prod | Production-readiness forensic audit, phase roadmap, completion log, error matrix, actual status, and deploy checklist |
| `control-panel-plan/` | Folder | CP-Phase 01–07 | Control Panel, Admin Login, Group Management, Multi-Auth (`None`/`Bearer`/`OAuth 2.0`), and AI Parity audit, roadmap, logs, error matrix, and status |
| `cf-pages-auto-setup-plan/` | Folder | CFP-Phase 01–05 | Cloudflare Pages `functions/`, durable D1 `admin_config`, idempotent D1/R2/Secrets auto-provisioning audit, roadmap, logs, error matrix, contract, and status |
| `cf-pages-readiness-audit/` | Folder | PFR-Audit (`BASELINE-06`) | Deep source-code forensic audit of all app routes/modules/manifests + Wrangler/Cloudflare Pages blockers (`BUG-CFP-01`..`06`), `PFR-Phase-01`..`03` & `PFR-Patch-01` completion logs |
| `multi-agent-hardening-plan/` | Folder | MAH-Plan (`BASELINE-06`) | Forensic audit, Scope Locks, 4-phase roadmap (`MAH-Phase-01`..`04`), error-handling matrix, completion tracker & actual status ledger for multi-agent concurrency hardening |
| `ui-polish-plan/` | Folder | UI-Polish | UI-Only forensic audit of `src/admin/ui.ts`, design suggestions, and phase roadmap |
| `ai-identity-plan/` | Folder | AIID-Phase 01–05 | Forensic audit, exact Scope Locks, 5-phase roadmap, error matrix & status ledger for Per-MCP 5-char Unique ID, Description/Instructions, Group Identity & Master AI Instructions |
