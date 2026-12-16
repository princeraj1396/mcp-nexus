# project/ — Internal A–Z Project Encyclopedia

## Purpose
This Git-tracked directory is the complete, living internal reference ("A–Z anatomy") of `mcp-nexus`. It documents every detail of how the project is built and maintained so any developer or AI agent can understand the entire system without guessing.

## What Must Be Documented Here
- Every feature and component in full technical detail.
- Every file's exact path, purpose, and responsibility.
- Every exported and internal function — what it does, its inputs/outputs, and where it is called.
- Exact setup procedures and where every piece of logic lives.
- Why each module/dependency was chosen, and where/when/how it is used.
- Chronological step/phase logs of every update, feature addition, and bug fix.

## When to Use & Update This Folder
- **On every single code change, update, fix, or addition:** Immediately update the relevant Markdown files in `project/` alongside the code change.
- Never defer updating `project/` to a later phase.

## Rules
1. Keep every detail 100% synchronized with the actual source code in `src/`, `schema.sql`, and `wrangler.toml`.
2. Update `MANIFEST.md` in this folder and affected subfolders whenever files change.
