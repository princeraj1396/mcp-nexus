# project/modules/ — Files, Functions & Module Map

## Purpose
Documents the complete internal anatomy of every source file, function, dependency, and logic location in `mcp-nexus`.

## What Goes Here
- Exact file path and responsibility of every file in `src/`, `schema.sql`, and config files.
- Function-level breakdowns (purpose, parameters, return values, callers).
- Rationale for every third-party module/library (why it is used, where, when, and how).
- Logic location map (routing, auth, encryption, transport detection, D1 queries, R2 offloading).

## When to Update
- Immediately whenever a file, function, dependency, or internal logic flow is added, modified, or removed.
- Keep `MANIFEST.md` updated with every file added here.
