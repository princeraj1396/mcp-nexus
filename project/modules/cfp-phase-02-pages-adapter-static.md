# CFP-Phase-02 — Cloudflare Pages Functions Adapter & Output Anatomy

- **Phase:** `CFP-Phase-02`
- **Covered Files:** `functions/[[path]].ts`, `scripts/cf-build-pages.mjs`, `tsconfig.json`

---

## 1. `functions/[[path]].ts`
- **`PagesFunctionContext`:** Minimal structural interface covering Cloudflare Pages `request`, `env`, `waitUntil`, `passThroughOnException`, and `props`.
- **`onRequest(context)`:** Bridges Pages Functions requests directly into `app.fetch(context.request, context.env as Env, executionCtx)` (`src/index.ts`), preserving `app.onError` redaction, security headers, `/admin` CSP, browser `/` redirect, and `/:secret/*` MCP routing with zero extra dependencies.

## 2. `scripts/cf-build-pages.mjs`
- **`buildPagesOutput({ outDir = "dist" })`:** Creates `dist/` containing:
  - `_routes.json` (`{ "version": 1, "include": ["/*"], "exclude": [] }`) so every path runs inside `functions/[[path]].ts`.
  - `.keep` non-empty marker file so Cloudflare Pages accepts the output directory.
  - Explicitly deletes any stale `dist/index.html` and throws if `index.html` remains (`CFP-EH-04`).
