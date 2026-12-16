# notes/BASELINE/ — Baseline Freeze Records

## Purpose
Stores immutable baseline snapshots and milestone freeze documents capturing the exact state of `mcp-nexus` at key checkpoints.

## When to Use This Folder
- When freezing an initial architecture/scaffold baseline (`00_BASELINE_FREEZE.md`).
- When cutting major releases or phase milestones that future changes will reference.

## Rules
1. Do not overwrite past freeze records; add new numbered baseline files (`01_...`, `02_...`) for subsequent freezes.
2. Update `MANIFEST.md` whenever a new baseline document is added.
