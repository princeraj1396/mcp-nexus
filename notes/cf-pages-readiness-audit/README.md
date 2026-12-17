# notes/cf-pages-readiness-audit/ — Purpose & Rules

This folder holds the **source-verified forensic audit, bug/mismatch proof ledger, scope-locked remediation roadmap, and phase completion log** for making `mcp-nexus` 100% production-ready on **Cloudflare Pages & Functions** without modifying, removing, or breaking any existing feature.

## Mandatory Usage Rules
1. **Strict Evidence Policy:** Every finding recorded here cites verified file paths, exact line numbers, verbatim code blocks, and actual CLI/runtime inspection output (e.g., `wrangler@4.175.0` internals). Never add unverified claims or guesswork.
2. **Scope Lock Enforcement:** Before editing any code under `src/`, `scripts/`, `server.ts`, `package.json`, `tests/`, or `docs/`, verify the target file is explicitly listed under **Allowed Files** for the active phase in `002-SCOPE-LOCKED-FIX-ROADMAP.md`.
3. **Bilingual Clarity:** Documents are maintained in English with a clear Bangla summary/explanation section underneath for fast operator & agent alignment.
4. **Update Discipline:** Update `003-PHASE-COMPLETION-LOG.md` and `MANIFEST.md` immediately upon completing each fix phase.
