# `MAH-Phase-01` — Concurrent OAuth 2.0 Single-Flight Refresh & `401` Auto-Retry

- **Phase ID:** `MAH-Phase-01`
- **Date Completed:** `2026-12-17`
- **Target Solved:** Finding `MAH-01` (`ERR-MAH-01`, `ERR-MAH-02`)
- **Strict Scope Lock:** Only `src/proxy/oauth.ts`, `src/proxy/client.ts`, `project/**`, and `notes/**` modified. Zero changes to `src/index.ts`, `src/admin/*`, `src/server.ts`, `src/proxy/transport.ts`, `src/storage/*`, `src/utils/*`, `schema.sql`, `server.ts`, `scripts/*`, `functions/*`, `package.json`, or `wrangler.toml`.

---

## 1. Summary of Changes

1. **`src/proxy/oauth.ts` (`ERR-MAH-01`):**
   - Added `forceRefresh?: boolean` to `resolveServerAuthHeader`.
   - Added isolate-level `inFlightOAuthRefreshes` Promise coalescing keyed by `${alias}:${tokenUrl}:${encrypted_oauth_tokens ?? ""}:${forceRefresh ? "force" : "auto"}` so concurrent AI agent calls against the same expiring OAuth 2.0 token issue a single upstream refresh request and receive isolated `secretsToRedact` arrays.
   - Added `tryReadRotatedBundleFromD1` recovery inside the `refreshAccessToken` error branch: if another edge isolate rotated `encrypted_oauth_tokens` in D1 moments earlier (`!== previousEncryptedTokens`) and the fresh bundle is valid, it decrypts and returns that bundle instead of throwing `invalid_grant`.

2. **`src/proxy/client.ts` (`ERR-MAH-02`):**
   - Added `isUnauthorizedRemoteError(error)` matching HTTP `401`, `unauthorized`, and `invalid_token` transport failures.
   - Updated `discoverRemoteMcpForRecord` and `executeRemoteToolForRecord` so that when an `oauth2` server throws a transport `401` error, it forces a single token refresh via `resolveServerAuthHeader({ ..., forceRefresh: true })`, merges newly decrypted/refreshed secrets into `secretsToRedact`, and retries the upstream call once before propagating any sanitized failure.

---

## 2. Verification

- `compile_applet` & `lint_applet` (`tsc --noEmit`): PASS (`0` errors)
- `npm run build:pages`: PASS (`dist/_routes.json` generated, `0` TS errors)
- `npm test`: PASS (`9 / 9` suites, `71 / 71` tests)
- `tsx` multi-agent concurrency smoke test: Verified `Promise.all` concurrent refresh emits `1` fetch call with isolated secret arrays, and cross-isolate D1 rotation failure recovers cleanly (`MAH_PHASE_01_SMOKE_OK`).
