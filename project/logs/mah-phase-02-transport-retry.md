# `MAH-Phase-02` — Upstream `429`/`5xx` Error Classification & Read-Only Discovery Retry

- **Phase ID:** `MAH-Phase-02`
- **Date Completed:** `2026-12-17`
- **Target Solved:** Finding `MAH-02` (`ERR-MAH-03`, `ERR-MAH-04`)
- **Strict Scope Lock:** Only `src/proxy/transport.ts`, `src/proxy/client.ts`, `project/**`, and `notes/**` modified. Zero changes to `src/index.ts`, `src/admin/*`, `src/server.ts`, `src/proxy/oauth.ts`, `src/storage/*`, `src/utils/*`, `schema.sql`, `server.ts`, `scripts/*`, `functions/*`, `package.json`, or `wrangler.toml`.

---

## 1. Summary of Changes

1. **`src/proxy/transport.ts` (`ERR-MAH-03`, `ERR-MAH-04`):**
   - Exported `parseRetryAfterSeconds(rawHeader)` (numeric seconds & HTTP-date bounded `1..3600s`) and `formatUpstreamHttpError(status, retryAfterHeader)`.
   - Updated `createSafeFetch` to cancel response bodies and surface actionable, secret-free errors on `429` (`Remote MCP rate limited (HTTP 429 Too Many Requests)...`) and `502`/`503`/`504` (`Remote MCP upstream unavailable (HTTP <status> <reason>).`).
   - Updated `connectWithDualTransport` so `429` and `401` errors propagate immediately instead of retrying SSE fallback unnecessarily.

2. **`src/proxy/client.ts` (`ERR-MAH-04`):**
   - Split `discoverRemoteMcpOnce` and exported `discoverRemoteMcp` (preserving exact 3-arg call compatibility with an optional 4th `{ retryDelayMs }` option).
   - Added `isTransientDiscoveryError` + bounded **1-time** `250ms` backoff retry exclusively for idempotent `tools/list` discovery (`502`/`503`/`504`/network drops), explicitly excluding `400`/`401`/`403`/`404`/`429`/SSRF/redirect cap errors.
   - Kept `executeRemoteTool` non-retrying on `5xx`/network failures so remote tool write actions are never duplicated.

---

## 2. Verification

- `compile_applet` & `lint_applet` (`tsc --noEmit`): PASS (`0` errors)
- `npm run build:pages`: PASS (`dist/_routes.json` generated, `0` TS errors)
- `npm test`: PASS (`9 / 9` suites, `71 / 71` tests)
- `tsx` smoke check: Verified `parseRetryAfterSeconds`, `formatUpstreamHttpError`, and `createSafeFetch` `429`/`503` handling (`MAH_PHASE_02_SMOKE_OK`).
