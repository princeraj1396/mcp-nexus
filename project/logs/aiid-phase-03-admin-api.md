# AIID-Phase-03 Log — Admin REST Control API for `short_id`, `aiInstruction`, Group Identity CRUD & Master AI Instructions

- **Date:** `2026-12-18`
- **Status:** `COMPLETED`
- **Scope Lock:** `src/admin/routes.ts`

## What Was Implemented

1. **`GET /api/admin/overview`:**
   - Preloads `gateway_settings` (`master_ai_instruction`) via `getGatewaySetting` and exposes `hasMasterInstruction` in both top-level response and `stats`, alongside enriched `groups` (`name`, `count`, `description`, `ai_instruction`).
2. **`GET /api/admin/servers`, `POST /api/admin/servers`, `PATCH /api/admin/servers/:alias`, `POST /api/admin/servers/:alias/test`, `DELETE /api/admin/servers/:alias`:**
   - Added Zod-validated `aiInstruction` (`max(2000)`) on server creation and update payloads.
   - Allocates a 5-char `short_id` on `POST /api/admin/servers` via `allocateUniqueShortId`.
   - Expanded `?q=` search haystacks in `GET /api/admin/servers` to match `srv.short_id` and `srv.ai_instruction`.
   - Enabled dual lookup (`alias` or 5-char `short_id`) via `resolveMcpServerByIdentifier` on `PATCH`, `POST .../test`, and `DELETE`, while keeping strict alias uniqueness on `POST`.
3. **Group Identity CRUD Endpoints (`/api/admin/groups*`):**
   - `GET /api/admin/groups`: Returns merged groups list (`mcp_groups` metadata + `mcp_servers` counts).
   - `POST /api/admin/groups`: Validates `name`, `description` (`max(500)`), and `aiInstruction` (`max(2000)`), persists via `upsertMcpGroup`.
   - `PATCH /api/admin/groups/:name`: Supports updating `description`/`aiInstruction` and renaming custom groups (protects `"General"`, returns `409` on target conflict, `404` if missing).
   - `DELETE /api/admin/groups/:name`: Protects `"General"` (`400`), deletes custom group metadata, and safely reassigns any member servers to `"General"` (`reassignedCount`).
4. **Master Entry AI Instruction Endpoints (`/api/admin/instructions`):**
   - `GET /api/admin/instructions`: Returns `{ masterInstruction, updatedAt }`.
   - `PUT /api/admin/instructions`: Validates Zod `max(10000)` characters and stores `master_ai_instruction` via `setGatewaySetting`, returning `503 SCHEMA_MIGRATION_PENDING` cleanly if legacy D1 lacks the table.

## Verification Proof
- `compile_applet` (`npm run build` / `tsc --noEmit`): PASS (`0` errors)
- `lint_applet` (`tsc --noEmit`): PASS (`0` errors)
- `npm test` (`vitest run`): PASS (`9 / 9` files, `78 / 78` tests)
- `npm run build:pages`: PASS
- `grep -rnE "node:" src/`: PASS (`0` Node.js imports in `src/`)
