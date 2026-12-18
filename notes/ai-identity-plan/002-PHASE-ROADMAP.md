# 002 — A–Z Implementation Phase Roadmap (`AIID-Phase-01` .. `AIID-Phase-05`)

- **Initiative:** `AI-Identity & Instructions` (`AIID`)
- **Anchored Baseline:** `BASELINE-10`
- **Core Rule:** Each phase is strictly Scope-Locked, implemented sequentially only after operator approval, verified (`compile_applet`, `lint_applet`, `npm test`, `npm run build:pages`), and logged in `003-PHASE-COMPLETION-LOG.md` and `project/logs/`.

---

## Phase Overview

| Phase | Title | Scope-Locked Files | Primary Goal |
| --- | --- | --- | --- |
| **`AIID-Phase-01`** | Database Schema, Crypto Short ID, D1 Layer, Auto-Migration & Node Mock | `schema.sql`, `src/types.ts`, `src/utils/crypto.ts`, `src/storage/d1.ts`, `scripts/cf-auto-setup.mjs`, `server.ts` | Add `short_id` (5-char), `ai_instruction`, `mcp_groups`, `gateway_settings`, legacy D1 fallbacks & full Node mock parity |
| **`AIID-Phase-02`** | MCP Gateway Entry Instructions, Short-ID Lookup & Rich Context Formatting | `src/server.ts`, `src/index.ts` | Inject Master AI Instruction into `McpServer(..., { instructions })` + `list_mcps`, support lookup by `alias` or 5-char `short_id`, expose Group & Per-MCP Instructions |
| **`AIID-Phase-03`** | Admin REST Control API Endpoints & Validations | `src/admin/routes.ts` | Support `short_id` + `aiInstruction` on servers API, Group Identity CRUD (`/api/admin/groups*`), and Master Instructions API (`/api/admin/instructions`) |
| **`AIID-Phase-04`** | Compact Web Control Panel UI (`src/admin/ui.ts`) | `src/admin/ui.ts` ONLY | Add 5-char Unique ID badge + copy, Description + AI Instruction fields in Server Modal, `+ Add Group` modal, and `AI Instructions` sidebar page + editor |
| **`AIID-Phase-05`** | Automated Regression Tests, Documentation Sync & Final Freeze | `tests/*.test.ts`, `project/**`, `docs/**`, `notes/**` | Add tests for all 5 features (`78 -> 95+` tests), verify browser UI + Cloudflare Pages dry-run, sync `docs/` + `project/`, freeze `BASELINE-11` |

---

## Detailed Phase Blueprints

### `AIID-Phase-01` — Schema, Types, 5-Char Short ID Generator, D1 Storage & Auto-Setup
* **Scope Lock:** `schema.sql`, `src/types.ts`, `src/utils/crypto.ts`, `src/storage/d1.ts`, `scripts/cf-auto-setup.mjs`, `server.ts`
* **Exact Changes:**
  1. `schema.sql`:
     - Add `short_id TEXT` + `ai_instruction TEXT NOT NULL DEFAULT ''` to `mcp_servers`.
     - Add `CREATE UNIQUE INDEX IF NOT EXISTS idx_mcp_servers_short_id ON mcp_servers (short_id);`.
     - Add `CREATE TABLE IF NOT EXISTS mcp_groups (name TEXT PRIMARY KEY, description TEXT NOT NULL DEFAULT '', ai_instruction TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL DEFAULT (datetime('now')), updated_at TEXT NOT NULL DEFAULT (datetime('now')));`.
     - Add `CREATE TABLE IF NOT EXISTS gateway_settings (key TEXT PRIMARY KEY, value TEXT NOT NULL DEFAULT '', updated_at TEXT NOT NULL DEFAULT (datetime('now')));`.
  2. `src/types.ts`:
     - Add `short_id?: string` and `ai_instruction?: string` to `McpServerRecord` and `McpServerPublicInfo`.
     - Extend `McpGroupSummary` with `description?: string` and `ai_instruction?: string`.
     - Add `McpGroupRecord` and `masterInstruction?: string` (on `McpAgentContext`).
  3. `src/utils/crypto.ts`:
     - Export `generateShortId(length = 5): string` using Web Standard `crypto.getRandomValues` over unambiguous alphabet `ABCDEFGHJKLMNPQRSTUVWXYZ23456789` (32 chars, unbiased via bitmask `& 31`).
  4. `src/storage/d1.ts`:
     - Implement collision-safe `allocateUniqueShortId(db)` (retries up to 8 times if D1 hits collision).
     - Update `upsertMcpServer`, `updateMcpServerMeta`, `listMcpServers`, `getMcpServerByAlias` with `short_id` + `ai_instruction` support AND lazy backfill for legacy servers missing `short_id`, plus safe SQL fallback if columns/tables aren't migrated yet.
     - Add `resolveMcpServerByIdentifier(db, identifier)` matching `alias = ? OR UPPER(short_id) = UPPER(?)`.
     - Upgrade `listGroups(db)` to merge `mcp_groups` metadata with `mcp_servers` counts (`GROUP BY`), plus `upsertMcpGroup(db, ...)`, `deleteMcpGroup(db, name)` (unassigns/reassigns servers safely or blocks/reassigns to `'General'`).
     - Add `getGatewaySetting(db, key)` and `setGatewaySetting(db, key, value)` with `master_ai_instruction` support.
  5. `scripts/cf-auto-setup.mjs`:
     - Append `short_id` (`ALTER TABLE mcp_servers ADD COLUMN short_id TEXT;`) and `ai_instruction` (`ALTER TABLE mcp_servers ADD COLUMN ai_instruction TEXT NOT NULL DEFAULT '';`) to `REQUIRED_MCP_SERVER_COLUMNS`, plus `CREATE UNIQUE INDEX IF NOT EXISTS idx_mcp_servers_short_id ON mcp_servers (short_id);`.
  6. `server.ts`:
     - Upgrade `createInMemoryD1` and `LocalSnapshotState` (optional `groups`, `settings`) to execute all new queries cleanly.
* **Verification Gate:** `tsc --noEmit` (`0` errors), all `78/78` existing tests pass, `npm run build:pages` passes.

---

### `AIID-Phase-02` — MCP Gateway Entry Instruction, Short-ID Routing & Rich Context Formatting
* **Scope Lock:** `src/server.ts`, `src/index.ts`
* **Exact Changes:**
  1. `src/index.ts`:
     - In `handleMcpRequest(c)`, fetch `master_ai_instruction` safely via `getGatewaySetting(c.env.DB, "master_ai_instruction")` (ignoring errors if DB is unbound/un-migrated) and pass it via `agentContext.masterInstruction` to `createMasterMcpServer`.
  2. `src/server.ts`:
     - Pass `{ instructions: buildMasterGatewayInstructions(context?.masterInstruction) }` to `new McpServer(...)` so every MCP client receives the Master Entry Instruction immediately on `initialize`.
     - Update `connect_mcp` and `edit_mcp` to accept optional `aiInstruction` (max `2000` chars) and support resolving target server by either `alias` or 5-char `shortId` (`resolveMcpServerByIdentifier`).
     - Update `call_tool` and `disconnect_mcp` `alias` lookup to also resolve 5-char `short_id` seamlessly (e.g. `alias: "K7M9P"` or `alias: "github"`).
     - Upgrade `list_mcps`:
       - Prepend `[Master Gateway Instruction]` block (if configured and full listing requested).
       - Render Group Identity header (Description + Group AI Instruction) ONLY for groups present in the visible result (strictly honoring `allowedGroupSet` / `?groups=`).
       - Display `[ID: ${srv.short_id}]` in `### ${srv.alias} [ID: ${srv.short_id}]` plus `Description` and `AI Instruction`.
* **Verification Gate:** `compile_applet`, `lint_applet`, `npm test` (`78/78` pass).

---

### `AIID-Phase-03` — Admin REST Control Plane Endpoints (`/api/admin/*`)
* **Scope Lock:** `src/admin/routes.ts`
* **Exact Changes:**
  1. `GET /api/admin/overview`: Include `hasMasterInstruction: boolean` and enriched `groups` (`name`, `count`, `description`, `ai_instruction`).
  2. `POST /api/admin/servers` & `PATCH /api/admin/servers/:alias`: Accept optional `aiInstruction` (max `2000` chars), return server with `short_id` and `ai_instruction`, and include `short_id` & `ai_instruction` in `GET /api/admin/servers?q=` search haystacks!
  3. Group Identity Endpoints:
     - `GET /api/admin/groups`: Return merged groups list with counts, descriptions, and instructions.
     - `POST /api/admin/groups`: Create/update group (`name` via `normalizeGroupName`, `description` max `500`, `aiInstruction` max `2000`). Reject duplicate rename conflicts cleanly (`409`).
     - `PATCH /api/admin/groups/:name`: Rename group (propagating `group_name` on `mcp_servers` safely in batch/sequence) and update `description` / `aiInstruction`.
     - `DELETE /api/admin/groups/:name`: Protect `"General"`, remove custom group metadata and reassign any member servers safely to `"General"` (zero orphaned servers).
  4. Master AI Instruction Endpoints:
     - `GET /api/admin/instructions`: Return `{ masterInstruction, updatedAt }`.
     - `PUT /api/admin/instructions`: Validate Zod (`max(10000)` chars), save to D1 `gateway_settings`, return `{ ok: true, masterInstruction }`.
* **Verification Gate:** `compile_applet`, `lint_applet`, `npm test` (`78/78` pass).

---

### `AIID-Phase-04` — Ultra-Compact Control Panel UI (`src/admin/ui.ts`)
* **Scope Lock:** `src/admin/ui.ts` ONLY
* **Exact Changes (matching existing compact 13px / 32px / 210px design tokens):**
  1. **5-Char Unique ID Badge in Server Table Row:** Display compact monospace badge `[K7M9P]` next to `srv.alias` with 1-click copy-to-clipboard and toast feedback; searchable via top search box.
  2. **Upgraded Server Add/Edit Modal (`#server-form`):**
     - Show read-only `Unique ID` pill in header when editing.
     - Make `#srv-desc` clean full-width compact field.
     - Add compact `<textarea id="srv-ai-instruction">` ("AI Usage Instruction (optional)") under a clean collapsible or structured section without bloating modal height.
  3. **`+ Add Group` Button & Group Identity Popup Modal:**
     - Add compact `+ Add` button next to `Groups` title in sidebar (`210px`) + small edit icon beside custom group rows.
     - Create `#group-modal-backdrop` popup (`max-width: 480px`) containing **Group Name**, **Group Description**, and **Group AI Instruction** textarea.
     - Show a compact collapsible Group Context banner above the server table when viewing a specific group that has a description or instruction.
  4. **Main AI Instructions Page View (Sidebar Switcher):**
     - Add **"AI Instructions"** navigation button right in the sidebar (`#nav-instructions-btn`, plus mobile button).
     - Clicking it smoothly switches the main workspace pane between **Servers Workspace** and **Master AI Instructions Page** (`#instructions-view`), with a crisp monospace/clean editor, live character counter, preview hint explaining MCP `initialize` + `list_mcps` delivery, and Save button.
     - Register Escape key + backdrop dismissal for the new Group Modal too!
* **Verification Gate:** `compile_applet`, `lint_applet`, `npm test` (`78/78`), `npm run build:pages`, plus live **Playwright visual inspection** on Desktop (`1440px`) and Mobile (`390px`) in Light & Dark modes.

---

### `AIID-Phase-05` — Regression Test Suite, Docs Sync & Final Baseline Freeze
* **Scope Lock:** `tests/*.test.ts`, `project/**`, `docs/**`, `notes/**`
* **Exact Changes:**
  1. Add comprehensive Vitest unit & integration tests covering:
     - 5-char `short_id` uniqueness, collision-free generation, dual lookup (`call_tool` / `edit_mcp` / `disconnect_mcp` via `short_id`), and legacy backfill.
     - Per-MCP `ai_instruction` save/edit/`list_mcps` output.
     - Group Identity (`mcp_groups` CRUD, empty group persistence, group merge with legacy servers, `?groups=` leak isolation, safe delete reassignment to `General`).
     - Master Entry-Point AI Instruction persistence, MCP `initialize` protocol `instructions` field delivery, and `list_mcps` banner injection.
     - `scripts/cf-auto-setup.mjs` D1 migration checks (`short_id` index, `ai_instruction`, `mcp_groups`, `gateway_settings`).
  2. Synchronize `project/` (`01`..`03`, module docs, logs, manifests) and `docs/` user/operator manuals.
  3. Freeze `BASELINE-11` in `notes/BASELINE/`.
* **Verification Gate:** All builds (`build`, `lint`, `build:pages`, `wrangler deploy --dry-run`) and **100% passing Vitest suite**.
