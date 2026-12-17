# `notes/cf-pages-auto-setup-plan/` — Cloudflare Pages Auto-Provisioning & Build Plan

## Purpose
This folder contains the forensic audit, strict scope-locked implementation roadmap, error-handling matrix, actual implementation status, API contract, and phase completion logs for the **Cloudflare Pages (`functions/`) + Idempotent D1/R2/Secrets Auto-Setup + Durable D1 Admin Auth** initiative (`CFP-Phase-01` through `CFP-Phase-05`).

## Rules for Contributors & AI Agents
1. **Baseline Locked:** All work builds strictly on top of `BASELINE-03` (`notes/BASELINE/03_CONTROL_PANEL_BASELINE_FREEZE.md`).
2. **Scope Lock Enforcement:** Execute only one phase at a time after explicit user approval, touching **only** the files listed under that phase's Scope Lock in `002-PHASE-ROADMAP.md`.
3. **Zero Feature Breakage:** Node.js (`server.ts`), Cloudflare Workers (`wrangler.toml` `main = "src/index.ts"`), existing 6 AI meta-tools, and `/admin` UI behavior must remain 100% functional throughout every phase.
4. **Synchronize Logs Immediately:** After each phase completes and passes verification (`npm run build && npm run lint && npm test`), update `003-PHASE-COMPLETION-LOG.md`, `004-ERROR-HANDLING-MATRIX.md`, `005-ACTUAL-IMPLEMENTATION-STATUS.md`, and `project/`.
5. **Keep `MANIFEST.md` Updated:** Update `MANIFEST.md` whenever files are added, renamed, or removed in this directory.
