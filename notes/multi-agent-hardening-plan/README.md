# notes/multi-agent-hardening-plan/ — Guide

## Purpose
Pre-implementation source-code forensic audit, error-handling matrix, phase-by-phase Scope-Locked roadmap, live completion tracker, and actual feature implementation ledger for hardening **`mcp-nexus`** to handle **heavy multi-agent concurrency & agent-scoped permissions** safely on top of `BASELINE-06`.

## Rules For Contributors & AI Agents
1. **Verify Against `BASELINE-06` First:** Every phase (`MAH-Phase-01` .. `MAH-Phase-04`) is anchored to `notes/BASELINE/06_MULTI_AGENT_PRE_UPGRADE_BASELINE_FREEZE.md`.
2. **Strict Scope Lock:** When executing any `MAH-Phase-*`, modify **only** the exact files listed in that phase's Scope Lock inside `001-FORENSIC-AUDIT-AND-SCOPE-LOCK.md` and `002-PHASE-ROADMAP.md`.
3. **Update Live Docs Every Phase:** After completing and verifying a phase, update `003-PHASE-COMPLETION-LOG.md`, `004-ERROR-HANDLING-MATRIX.md`, `005-ACTUAL-IMPLEMENTATION-STATUS.md`, `project/`, `docs/`, and `MANIFEST.md`.
4. **Zero Guesswork:** Cite only real file paths, line numbers, symbols, and verified test/build outputs.
