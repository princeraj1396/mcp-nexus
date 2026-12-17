# notes/control-panel-plan/ — Control Panel, Groups & Multi-Auth Audit, Roadmap & Trackers

## Purpose
This folder holds the complete **pre-implementation audit, Scope-Locked roadmap, and live progress tracking suite** frozen against `BASELINE-02` (`notes/BASELINE/02_NODE_CONTROL_PANEL_PRE_UPDATE_BASELINE.md`).

Every update for the Personal Web Control Panel, Admin Login, Group-Wise MCP Separation, Multi-Auth (`None` / `Bearer` / `OAuth 2.0`), and AI Agent Full Parity must be executed sequentially from **CP-Phase-01** to **CP-Phase-07** under strict **Scope Lock** so existing MCP gateway behavior (`/:secret/mcp`, `/:secret/sse`, `/health`, SSRF protection, AES-256-GCM encryption, R2 offloading) remains intact.

## Documents in This Suite
- `001-FORENSIC-GAP-AUDIT.md` — Line-by-line forensic gap audit (`CP-F01`–`CP-F09`) with exact file paths, line numbers, verbatim code block proofs, patch references, and Scope Locks.
- `002-PHASE-ROADMAP.md` — Step-by-step A–Z implementation roadmap (`CP-Phase-01`–`CP-Phase-07`).
- `003-PHASE-COMPLETION-LOG.md` — Live phase progress dashboard and completion log (completed vs. remaining phases, exact changes, Scope-Lock verification).
- `004-ERROR-HANDLING-MATRIX.md` — Complete catalog of existing error handling (`BASELINE-02`) and planned error-handling upgrades (`CP-EH-01`–`CP-EH-12`).
- `005-ACTUAL-IMPLEMENTATION-STATUS.md` — Live truth table of what is currently working, what each phase adds, and what remains pending.
- `006-ARCHITECTURE-AND-SYNC-CONTRACT.md` — Bi-directional Panel ↔ AI Agent sync model, security boundary table, and Control Panel UX layout specification.

## Rules
1. Never edit code files outside the active phase's **Scope Lock**.
2. After completing each phase, immediately run `npm run typecheck && npm test` and update `003-PHASE-COMPLETION-LOG.md`, `004-ERROR-HANDLING-MATRIX.md`, `005-ACTUAL-IMPLEMENTATION-STATUS.md`, and `project/`.
3. Keep `MANIFEST.md` updated whenever files in this directory change.
