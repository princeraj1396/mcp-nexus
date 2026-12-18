# AIID-Phase-02 Log — MCP Gateway Entry Instructions, Short-ID Routing & Rich Context Formatting

- **Date:** `2026-12-18`
- **Status:** `COMPLETED`
- **Scope Lock:** `src/server.ts`, `src/index.ts`

## What Was Implemented

1. **`src/index.ts` (`handleMcpRequest`):**
   - Safely preloads `master_ai_instruction` from D1 (`gateway_settings`) via `getGatewaySetting(c.env.DB, MASTER_AI_INSTRUCTION_KEY)` when `DB.prepare` is available, catching any missing-table or unbound-DB errors without disrupting MCP handshakes.
   - Passes `agentContext.masterInstruction` to `createMasterMcpServer(c.env, agentContext)`.
2. **`src/server.ts`:**
   - **MCP Entry-Point Instructions:** Passed `{ instructions: buildMasterGatewayInstructions(context?.masterInstruction) }` to `new McpServer(...)` so every MCP client receives gateway usage guidance and operator-configured Master Instructions immediately during the `initialize` handshake.
   - **5-Char Short ID Allocation & Dual Lookup:** Updated `connect_mcp` to allocate & display `Unique Short ID`, and updated `connect_mcp`, `edit_mcp`, `list_mcps`, `call_tool`, and `disconnect_mcp` to resolve target servers by either `alias` or case-insensitive 5-character `short_id` via `resolveMcpServerByIdentifier`. Preserved canonical `record.alias` for R2 offload keys and `execution_logs`.
   - **Per-MCP `aiInstruction` Support:** Added `aiInstruction` (max `2000` chars) to `connect_mcp` and `edit_mcp`, and rendered `- Short ID:` and `- AI Instruction:` inside `formatServerSection`.
   - **Group Identity & Master Banner in `list_mcps`:** Prepended `[Master Gateway Instruction]` on full listings and `[Group Identity & Instructions]` strictly for visible/allowed groups (`isGroupAllowed`), preventing metadata leaks across `?groups=` scopes.

## Verification Proof
- `compile_applet` (`npm run build` / `tsc --noEmit`): PASS (`0` errors)
- `lint_applet` (`tsc --noEmit`): PASS (`0` errors)
- `npm test` (`vitest run`): PASS (`9 / 9` files, `78 / 78` tests)
- `npm run build:pages`: PASS
- `grep -rnE "node:" src/`: PASS (`0` Node.js imports in `src/`)
