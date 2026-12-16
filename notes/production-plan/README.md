# notes/production-plan/ — Production Readiness Audit, Roadmap & Trackers

## Purpose
This folder holds the complete **pre-production planning and tracking suite** frozen against Baseline commit `52ef25b8829b355ab0ef8e4c95509e9a8730ceec` (`notes/BASELINE/00_BASELINE_FREEZE.md`).

Every production bugfix and hardening update must be executed sequentially from **Phase-01** to **Phase-06** under strict **Scope Lock** so no unrelated files, APIs, or behaviors are broken.

## Documents in This Suite
- `001-FORENSIC-PRODUCTION-AUDIT.md` — Line-by-line forensic audit with verbatim code proofs, patch references, and Scope Locks (`F-01`–`F-10`).
- `002-PHASE-ROADMAP.md` — Step-by-step A–Z implementation roadmap (`Phase-01`–`Phase-06`).
- `003-PHASE-COMPLETION-LOG.md` — Live phase progress dashboard and completion log (completed vs. remaining phases, exact changes, scope-lock verification).
- `004-ERROR-HANDLING-MATRIX.md` — Complete catalog of existing error handling and planned production error-handling upgrades.
- `005-ACTUAL-IMPLEMENTATION-STATUS.md` — Live truth table of what is currently working, what each phase adds, and what remains pending.
- `006-PRODUCTION-DEPLOYMENT-CHECKLIST.md` — Zero-guesswork Cloudflare Workers deployment & smoke-test checklist.

## Rules
1. Never edit files outside the active phase's **Scope Lock**.
2. After completing each phase, immediately update `003-PHASE-COMPLETION-LOG.md`, `004-ERROR-HANDLING-MATRIX.md`, `005-ACTUAL-IMPLEMENTATION-STATUS.md`, and `project/`.
3. Keep `MANIFEST.md` updated whenever files in this directory change.
