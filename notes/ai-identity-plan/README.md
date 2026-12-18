# notes/ai-identity-plan/ — Purpose & Contributor Rules

## Why This Directory Exists
This directory governs the **AI Identity, Unique Short IDs, Group Identity & Master AI Instructions (`AIID`)** upgrade for `mcp-nexus`, anchored to **`BASELINE-10`** (`notes/BASELINE/10_AI_IDENTITY_PRE_UPGRADE_BASELINE_FREEZE.md`).

Every finding, scope lock, phase roadmap, error matrix, completion log, and actual feature ledger here is derived strictly from direct source-code audits (`schema.sql`, `src/types.ts`, `src/storage/d1.ts`, `src/server.ts`, `src/index.ts`, `src/admin/routes.ts`, `src/admin/ui.ts`, `server.ts`, `scripts/cf-auto-setup.mjs`).

## Mandatory Execution Rules
1. **Strict Phase Scope Lock:** Only files explicitly whitelisted for the active phase (`AIID-Phase-01` .. `AIID-Phase-05`) may be edited.
2. **Zero Feature Regression:** All existing features (6 meta-tools, No-Auth/Bearer/OAuth 2.0, R2 offloading, SSRF guards, single-flight OAuth refresh, Compact Control Panel UI, Cloudflare Worker + Pages parity) must remain 100% intact.
3. **Non-Destructive Additive Migration:** D1 schema changes (`short_id`, `ai_instruction`, `mcp_groups`, `gateway_settings`) must be strictly additive (`CREATE TABLE IF NOT EXISTS` / `ALTER TABLE ADD COLUMN`) and synced across `schema.sql`, `scripts/cf-auto-setup.mjs`, and `server.ts`, with safe un-migrated D1 SQL fallbacks in `src/storage/d1.ts`.
4. **Update Logs After Every Phase:** Immediately after finishing and verifying each phase (`compile_applet`, `lint_applet`, `npm test`, `npm run build:pages`), update `003-PHASE-COMPLETION-LOG.md`, `005-ACTUAL-IMPLEMENTATION-STATUS.md`, and `project/logs/`.
