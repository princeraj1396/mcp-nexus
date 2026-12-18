# 001 — Forensic Source Audit, Exact Code Block Proofs & Per-Phase Scope Locks

- **Initiative:** `AI-Identity & Instructions` (`AIID`)
- **Anchored Baseline:** `BASELINE-10` (`notes/BASELINE/10_AI_IDENTITY_PRE_UPGRADE_BASELINE_FREEZE.md`)
- **Audit Method:** Direct line-by-line inspection of runtime source files (Zero assumptions).

---

## 1. Forensic Findings & Exact Code Block Proofs

### Finding `AIID-01`: No 5-Character Unique Short ID (`short_id`) on Remote MCP Servers
- **Exact File & Lines:** `schema.sql:3-19`, `src/types.ts:50-83`, `src/storage/d1.ts:160-206`
- **Code Proof (`schema.sql:3-10`):**
```sql
CREATE TABLE IF NOT EXISTS mcp_servers (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  alias TEXT UNIQUE NOT NULL,
  group_name TEXT NOT NULL DEFAULT 'General',
  description TEXT NOT NULL DEFAULT '',
  url TEXT NOT NULL,
```
- **Code Proof (`src/server.ts:905-907` & `src/storage/d1.ts:312-324`):**
```ts
const record = await getMcpServerByAlias(db, alias);
// SELECT * FROM mcp_servers WHERE alias = ? AND status = 'active' LIMIT 1
```
- **Forensic Diagnosis:**
  1. Only auto-increment integer `id` and `alias` exist. When dozens of MCP servers are registered, AI agents must type long or nuanced aliases and have no compact 5-character lookup ID.
  2. `getMcpServerByAlias` only matches `WHERE alias = ?` and cannot resolve a 5-char `short_id`.
- **Exact Patch Target:**
  - Add `short_id TEXT UNIQUE` to `mcp_servers` (`schema.sql`, `scripts/cf-auto-setup.mjs`, `server.ts`), generate a safe 5-char ID (`[A-HJ-NP-Z2-9]{5}`, omitting confusing `0/O/1/I`) via `crypto.getRandomValues` (100% Web Standard API), create `resolveMcpServerByIdentifier(db, identifier)` matching `alias = ? OR UPPER(short_id) = UPPER(?)`, and lazily backfill `short_id` for legacy rows without one.

---

### Finding `AIID-02`: Per-MCP `ai_instruction` Missing + Description UI Field Cramped
- **Exact File & Lines:**
  - `schema.sql:3-19` (`description` exists at line 7, `ai_instruction` absent)
  - `src/admin/ui.ts:1675-1679` (`#srv-desc` single-line `<input type="text">`)
  - `src/server.ts:101-114` (`formatServerSection`)
- **Code Proof (`src/admin/ui.ts:1675-1678`):**
```html
        <div class="field">
          <label class="field-label" for="srv-desc">Description (optional)</label>
          <input id="srv-desc" class="input" type="text" maxlength="500" placeholder="Short purpose note" />
        </div>
```
- **Code Proof (`src/server.ts:101-114`):**
```ts
  const lines = [
    `### ${srv.alias}`,
    `- Group: ${srv.group_name}`,
    ...(srv.description ? [`- Description: ${srv.description}`] : []),
    `- URL: ${srv.url}`,
    ...
```
- **Forensic Diagnosis:**
  1. `description` already exists across D1, Admin API, and Meta-Tools, but `#srv-desc` sits inside a narrow `.grid-2` cell as a single-line `<input>`—making clear multi-sentence descriptions awkward to read/write.
  2. There is zero `ai_instruction` column or field to store exact per-MCP agent usage rules, constraints, or tool sequencing guidelines.
- **Exact Patch Target:**
  - Add `ai_instruction TEXT NOT NULL DEFAULT ''` to `mcp_servers` (`schema.sql`, `scripts/cf-auto-setup.mjs`, `server.ts`, `src/storage/d1.ts`, `src/types.ts`).
  - Expose optional `aiInstruction` (max `2000` chars) in `connect_mcp`, `edit_mcp`, `POST /api/admin/servers`, `PATCH /api/admin/servers/:alias`, and render `- AI Instruction: ...` in `formatServerSection()`.
  - Upgrade `#server-form` (`src/admin/ui.ts`) to provide clean full-width compact fields for **Description** and **AI Instruction (for AI Agents)**.

---

### Finding `AIID-03`: Groups Have No Database Table, Identity, Description, or Instruction
- **Exact File & Lines:** `schema.sql:45-46`, `src/storage/d1.ts:398-413`, `src/types.ts:85-88`, `src/admin/ui.ts:1505-1506`
- **Code Proof (`src/storage/d1.ts:398-413`):**
```ts
export async function listGroups(db: D1Database): Promise<McpGroupSummary[]> {
  const result = await db
    .prepare(
      `SELECT group_name AS name, COUNT(*) AS count
       FROM mcp_servers
       WHERE status = 'active'
       GROUP BY group_name
       ORDER BY group_name ASC`,
    )
    .all<{ name: string; count: number }>();

  return (result.results ?? []).map((row) => ({
    name: row.name || DEFAULT_GROUP_NAME,
    count: Number(row.count ?? 0),
  }));
}
```
- **Code Proof (`src/admin/ui.ts:1505-1507`):**
```html
        <div class="nav-section-title">Groups</div>
        <nav id="sidebar-groups" class="group-nav"></nav>
```
- **Forensic Diagnosis:**
  1. Groups are computed ephemerally from `mcp_servers.group_name`. There is no `mcp_groups` table, so groups cannot store `description` or `ai_instruction`, and newly added empty groups cannot persist.
  2. Sidebar lacks an **"+ Add Group"** button or Group Identity popup modal, and AI agents executing `list_mcps` have zero group-level explanation of *why* a group exists or *when/how* to use servers inside it.
- **Exact Patch Target:**
  - Create `mcp_groups` table (`name TEXT PRIMARY KEY`, `description TEXT NOT NULL DEFAULT ''`, `ai_instruction TEXT NOT NULL DEFAULT ''`, `created_at TEXT`, `updated_at TEXT`).
  - Update `listGroups()` in `src/storage/d1.ts` to **non-destructively merge** `mcp_groups` metadata with active `mcp_servers` counts (preserving un-registered legacy groups like `General` automatically, with `SELECT` fallback if `mcp_groups` table does not exist yet on an un-migrated DB).
  - Add `/api/admin/groups`, `/api/admin/groups/:name` endpoints in `src/admin/routes.ts` and compact `+ Add Group` button + Group Identity popup modal in `src/admin/ui.ts`.

---

### Finding `AIID-04`: No Master Entry-Point AI Instruction Storage, Protocol Delivery, or Dedicated Admin Page
- **Exact File & Lines:**
  - `src/server.ts:168-179` (`createMasterMcpServer` constructor)
  - `src/index.ts:185-188` (`handleMcpRequest`)
  - `node_modules/@modelcontextprotocol/sdk/dist/esm/server/index.d.ts:12-16` (`ServerOptions.instructions`)
- **Code Proof (`src/server.ts:176-179`):**
```ts
  const server = new McpServer({
    name: "mcp-nexus",
    version: APP_VERSION,
  });
```
- **Code Proof (`src/index.ts:185-188`):**
```ts
async function handleMcpRequest(c: Context<{ Bindings: Env }>): Promise<Response> {
  const agentContext = extractMcpAgentContext(c);
  const server = createMasterMcpServer(c.env, agentContext);
```
- **Code Proof (`@modelcontextprotocol/sdk/.../server/index.d.ts:15`):**
```ts
    /**
     * Optional instructions describing how to use the server and its features.
     */
    instructions?: string;
```
- **Forensic Diagnosis:**
  1. `McpServer` currently receives **zero `instructions`** during MCP `initialize` handshake.
  2. There is no `gateway_settings` D1 table to store operator-authored Master AI Instructions, no `/api/admin/instructions` REST endpoint, and no dedicated "AI Instructions" page view in `src/admin/ui.ts`.
  3. Furthermore, some MCP clients only pass `initialize.instructions` lightly in system context while relying heavily on `list_mcps` tool results—so **Dual Delivery** (both `McpServer(..., { instructions })` at connection initialization AND `[Master Gateway Instruction]` block in `list_mcps` output) guarantees every AI client reads the guide reliably.
- **Exact Patch Target:**
  - Create `gateway_settings` table (`key TEXT PRIMARY KEY`, `value TEXT NOT NULL DEFAULT ''`, `updated_at TEXT`).
  - Keep `createMasterMcpServer(env, context)` signature synchronous and 100% backward-compatible with `tests/server.test.ts` by adding `masterInstruction?: string` to `McpAgentContext`; preload it asynchronously inside `src/index.ts` `handleMcpRequest` (with safe catch if `DB` is unbound/un-migrated).
  - Add `GET /api/admin/instructions` & `PUT /api/admin/instructions` in `src/admin/routes.ts` and a compact **"AI Instructions"** page view in `src/admin/ui.ts` switched cleanly from the sidebar.

---

### Finding `AIID-05`: Auto-Migration Sync Gap Across `schema.sql`, `scripts/cf-auto-setup.mjs`, and `server.ts`
- **Exact File & Lines:**
  - `scripts/cf-auto-setup.mjs:12-37` (`REQUIRED_MCP_SERVER_COLUMNS`)
  - `server.ts:158-336` (`createInMemoryD1` SQL parser)
- **Code Proof (`scripts/cf-auto-setup.mjs:12-20`):**
```js
const REQUIRED_MCP_SERVER_COLUMNS = [
  {
    name: "group_name",
    sql: "ALTER TABLE mcp_servers ADD COLUMN group_name TEXT NOT NULL DEFAULT 'General';",
  },
```
- **Forensic Diagnosis (Critical Production Risk):**
  - On Cloudflare Pages rebuilds, `scripts/cf-auto-setup.mjs` runs `applyD1Schema`. Note: SQLite **`ALTER TABLE ... ADD COLUMN col TEXT UNIQUE` is REJECTED by SQLite/D1**! In SQLite, `UNIQUE` cannot be added inline inside `ALTER TABLE ADD COLUMN`; instead, it MUST add the plain column (`ALTER TABLE mcp_servers ADD COLUMN short_id TEXT;`) and then enforce uniqueness via `CREATE UNIQUE INDEX IF NOT EXISTS idx_mcp_servers_short_id ON mcp_servers (short_id);`.
  - Additionally, `server.ts` uses string-matching in `createInMemoryD1()` (`sql.includes("INSERT INTO ...")`, `sql.includes("UPDATE mcp_servers")`). Every new table/column query written in `src/storage/d1.ts` MUST have exact matching handlers in `server.ts` (`createInMemoryD1` + `LocalSnapshotState`).
- **Exact Patch Target:**
  - Use plain `ALTER TABLE mcp_servers ADD COLUMN short_id TEXT;` + `CREATE UNIQUE INDEX IF NOT EXISTS idx_mcp_servers_short_id ON mcp_servers (short_id);` in `scripts/cf-auto-setup.mjs` and `schema.sql`.
  - Add `groups` and `settings` maps + SQL handlers + optional snapshot serialization (`groups?: McpGroupRecord[]`, `settings?: GatewaySettingRecord[]`) to `server.ts` while remaining 100% compatible with old snapshot JSON files that lack them.

---

### Finding `AIID-06`: Group Scope Filtering (`?groups=`) vs. Group Identity Exposure
- **Exact File & Lines:** `src/server.ts:782-786`, `src/server.ts:919-929`
- **Forensic Diagnosis:** When an AI client connects with `?groups=Work` (`allowedGroups`), `list_mcps` must ONLY render the Group Identity Header (description + AI instruction) for groups inside `allowedGroupSet`, preventing metadata leakage of restricted groups.

---

### Finding `AIID-07`: Node-Runtime & Web Crypto Compatibility for `short_id` Generation
- **Exact File & Lines:** `AGENTS.md` Section 1 (`Zero Node.js Built-ins in src/`), `src/utils/crypto.ts`
- **Forensic Diagnosis:** `short_id` generator MUST live in `src/utils/crypto.ts` (or pure TS helper) using strictly `crypto.getRandomValues(new Uint8Array(5))` — zero `node:crypto` imports inside `src/`.

---

## 2. Exact Per-Phase Scope Locks

| Phase ID | Allowed Files (Strict Scope Lock) | Strictly Forbidden / Unchanged |
| --- | --- | --- |
| **`AIID-Phase-01`** | `schema.sql`, `src/types.ts`, `src/utils/crypto.ts`, `src/storage/d1.ts`, `scripts/cf-auto-setup.mjs`, `server.ts` | `src/admin/ui.ts`, `src/admin/routes.ts`, `src/server.ts`, `src/index.ts`, `src/proxy/**` |
| **`AIID-Phase-02`** | `src/server.ts`, `src/index.ts` | `src/admin/ui.ts`, `src/admin/routes.ts`, `src/proxy/**` |
| **`AIID-Phase-03`** | `src/admin/routes.ts` | `src/admin/ui.ts`, `src/server.ts`, `src/index.ts`, `src/proxy/**` |
| **`AIID-Phase-04`** | `src/admin/ui.ts` ONLY | All backend files (`src/index.ts`, `src/server.ts`, `src/admin/routes.ts`, `src/storage/**`, `src/proxy/**`, `schema.sql`, `server.ts`) |
| **`AIID-Phase-05`** | `tests/*.test.ts`, `project/**`, `docs/**`, `notes/**` | Production runtime behavior changes outside verified bugfixes |
