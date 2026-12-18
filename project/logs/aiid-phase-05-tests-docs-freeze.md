# AIID-Phase-05 — Automated Tests, Documentation Sync & `BASELINE-11` Freeze

- **Phase ID:** `AIID-Phase-05`
- **Date:** `2026-12-18`
- **Initiative:** `AI-Identity & Instructions` (`AIID`) — **Final Phase (`5 / 5`)**
- **Frozen Baseline Created:** `BASELINE-11` (`notes/BASELINE/11_AI_IDENTITY_COMPLETION_BASELINE_FREEZE.md`)
- **Supersedes:** `BASELINE-10` (`notes/BASELINE/10_AI_IDENTITY_PRE_UPGRADE_BASELINE_FREEZE.md`)

---

## Scope Lock Confirmation

- **Allowed & Modified:**
  - `tests/ai-identity.test.ts` (new end-to-end Vitest suite, 4 tests)
  - `project/01-MISSION-AND-OVERVIEW.md`
  - `project/02-FEATURES-AND-WORKFLOWS.md`
  - `project/logs/aiid-phase-05-tests-docs-freeze.md` (this file)
  - `project/logs/MANIFEST.md`
  - `docs/guides/meta-tools.md`
  - `docs/guides/control-panel-and-oauth.md`
  - `notes/BASELINE/11_AI_IDENTITY_COMPLETION_BASELINE_FREEZE.md`
  - `notes/BASELINE/MANIFEST.md`
  - `notes/ai-identity-plan/003-PHASE-COMPLETION-LOG.md`
  - `notes/ai-identity-plan/005-ACTUAL-IMPLEMENTATION-STATUS.md`
- **Strictly Untouched (Zero Runtime Code Edits):** `src/**`, `schema.sql`, `server.ts`, `scripts/**`, `package.json`, `functions/**`.

---

## What Was Added & Verified

### 1. New Automated Test Suite (`tests/ai-identity.test.ts`)
1. **Unambiguous 5-char `short_id` generation:** Verifies `generateShortId(5)` uses Web Crypto, excludes `0/O/1/I`, and produces near-unique outputs across 200 draws.
2. **D1 `short_id`, dual lookup, Group CRUD, gateway settings & legacy fallback:** Verifies `allocateUniqueShortId`, `resolveMcpServerByIdentifier` (alias + case-insensitive `short_id`), `upsertMcpGroup`, rename reassignment, `General` delete protection, safe group delete fallback to `General`, `getGatewaySetting`/`setGatewaySetting`, and graceful `no such table: gateway_settings` fallback.
3. **End-to-end MCP gateway delivery (`InMemoryTransport`):** Verifies `client.getInstructions()`, `connect_mcp` `short_id` assignment + `aiInstruction`, `list_mcps` `[Master Gateway Instruction]` and scope-isolated `[Group Identity & Instructions]` (hiding `PrivateOps` when `allowedGroups: ["Research"]`), and `call_tool`/`edit_mcp`/`disconnect_mcp` routing via case-insensitive `short_id` while logging canonical `record.alias`.
4. **Admin REST Control API & CSP-pure UI markers (`app.request`):** Verifies `401` auth guards, `403` CSRF guard, `400` validation (`> 10,000` chars), `/api/admin/instructions` `PUT`/`GET`, `/api/admin/groups*` CRUD (`409` rename conflict, `400` `General` rename/delete protection, `reassignedCount` on delete), `/api/admin/servers` `aiInstruction`, search by `short_id`/`ai_instruction`, `PATCH`/`DELETE` by `short_id`, `overview.hasMasterInstruction`, and `/admin` HTML marker/CSP purity checks.

During initial test execution, two mock/test-only mismatches in `tests/ai-identity.test.ts` were corrected strictly inside the test file (no `src/` changes):
- Aligned the mock `INSERT INTO mcp_servers` parameter destructuring order with `src/storage/d1.ts` (`short_id`, `ai_instruction` last).
- Seeded the `General` group metadata row before asserting `400` on `PATCH /api/admin/groups/General` rename (otherwise the route correctly returns `404` when neither metadata nor member servers exist).

### 2. Documentation Sync (`project/` & `docs/`)
- Synced `project/01-MISSION-AND-OVERVIEW.md` and `project/02-FEATURES-AND-WORKFLOWS.md` with exact implemented `AIID` data structures, meta-tool signatures, REST endpoints, and UI capabilities.
- Synced `docs/guides/meta-tools.md` (`aiInstruction`, dual `alias`/`short_id` targeting, `[Master Gateway Instruction]`, `[Group Identity & Instructions]`) and `docs/guides/control-panel-and-oauth.md` (`short_id` badge, `AI` pill, search fields, Group Identity modal + context banner + `General` protection, `AI Instructions` page + `Active`/`Empty` badges, Tools Drawer AI box).

### 3. Final Verification Results
- `npm test`: **PASS** — `10 / 10` test files, **`82 / 82` tests passed** (`4.82s`).
- `compile_applet`: **PASS** (`Build succeeded - the applet is compiled`).
- `lint_applet` (`tsc --noEmit`): **PASS** (`0` errors).
- `grep -rnE "node:" src/`: **PASS** (`ZERO NODE IMPORTS IN src/`).
- `npm run build:pages`: **PASS** (`dist/_routes.json` ready, `index.html` absent, `tsc --noEmit` clean).
