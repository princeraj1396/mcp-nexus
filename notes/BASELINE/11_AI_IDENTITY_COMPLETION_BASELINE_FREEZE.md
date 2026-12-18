# BASELINE-11 — AI-Identity & Instructions (`AIID`) Completion Freeze

- **Baseline ID:** `BASELINE-11` (**ACTIVE CANONICAL BASELINE**)
- **Freeze Date:** `2026-12-18`
- **Previous Active Baseline:** `BASELINE-10` (`notes/BASELINE/10_AI_IDENTITY_PRE_UPGRADE_BASELINE_FREEZE.md`, now superseded)
- **Initiative:** `AI-Identity & Instructions` (`AIID`) — **`5 / 5` Phases Completed & Verified**

---

## Completed Phases Summary

| Phase ID | Scope | Status | Verification |
| --- | --- | --- | --- |
| `AIID-Phase-01` | `schema.sql`, `src/types.ts`, `src/utils/crypto.ts`, `src/storage/d1.ts`, `scripts/cf-auto-setup.mjs`, `server.ts`, `tests/cf-pages.test.ts` | **COMPLETED** | `78/78` tests, `build:pages` PASS |
| `AIID-Phase-02` | `src/server.ts`, `src/index.ts` | **COMPLETED** | `78/78` tests, `build:pages` PASS |
| `AIID-Phase-03` | `src/admin/routes.ts` | **COMPLETED** | `78/78` tests, `build:pages` PASS |
| `AIID-Phase-04` | `src/admin/ui.ts` ONLY | **COMPLETED** | `78/78` tests, `build:pages` PASS, Playwright Light/Dark/Mobile PASS |
| `AIID-Phase-05` | `tests/ai-identity.test.ts`, `project/**`, `docs/**`, `notes/**` *(zero `src/` edits)* | **COMPLETED** | `10/10` suites (`82/82` tests), `compile_applet`, `lint_applet`, `build:pages` PASS |

---

## Delivered Capabilities Frozen in `BASELINE-11`

1. **5-Character Unambiguous `short_id`:** Web Crypto `generateShortId(5)` (excluding `0/O/1/I`), unique index `idx_mcp_servers_short_id`, preserved on reconnect, copyable badge in `/admin` rows and Edit modal.
2. **Per-MCP `description` & `ai_instruction`:** `description` (`<= 500` chars) and `ai_instruction` (`<= 2,000` chars) across D1, meta-tools (`connect_mcp`, `edit_mcp`, `list_mcps`), Admin REST API, Server modal, `AI` row pill, and Tools Drawer context box.
3. **Dual `alias` / `short_id` Lookup:** Supported case-insensitively across `list_mcps`, `call_tool`, `edit_mcp`, `disconnect_mcp`, and `/api/admin/servers/:id*`, always logging canonical `alias` in `execution_logs`.
4. **Group Identity (`mcp_groups`):** Dedicated metadata table with `description` & `ai_instruction`, `/api/admin/groups*` CRUD (`409` conflict guard, `General` protected from rename/delete, safe reassignment to `General` on delete), `+ Add Group` / Edit Group modal, in-page delete confirmation modal, and Group Context Banner.
5. **Master Gateway Entry Instructions (`gateway_settings`):** Stored under `master_ai_instruction` (`<= 10,000` chars), delivered via MCP `initialize.instructions` and `[Master Gateway Instruction]` in `list_mcps` (alongside scope-isolated `[Group Identity & Instructions]`), editable via `/admin` **AI Instructions** page with synced `Active`/`Empty` badges on desktop and mobile.
6. **Zero-Breakage Guarantees:** All existing Auth modes (`none`/`bearer`/`oauth2`), single-flight OAuth refresh, SSRF guards, R2 `>15,000`-char offloading, legacy D1/JSON snapshot fallbacks, and CSP-pure ultra-compact UI remain intact.

---

## Final Automated Verification Snapshot (`2026-12-18`)

- **Tests (`npm test`):** **PASS** — `10 / 10` test files, **`82 / 82` tests passed** (`4.82s`).
  - `tests/server.test.ts` (6), `tests/ai-identity.test.ts` (4), `tests/cf-pages.test.ts` (11), `tests/oauth.test.ts` (6), `tests/admin.test.ts` (3), `tests/transport.test.ts` (30), `tests/d1.test.ts` (6), `tests/r2.test.ts` (4), `tests/crypto.test.ts` (5), `tests/index.test.ts` (7).
- **Compile (`compile_applet`):** **PASS** (`Build succeeded - the applet is compiled`).
- **Typecheck (`lint_applet` / `tsc --noEmit`):** **PASS** (`0` errors).
- **Edge Runtime Guard (`grep -rnE "node:" src/`):** **PASS** (`ZERO NODE IMPORTS IN src/`).
- **Cloudflare Pages Build (`npm run build:pages`):** **PASS** (`dist/_routes.json` ready, `index.html` absent).
