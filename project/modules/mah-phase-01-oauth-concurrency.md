# Module Breakdown — `MAH-Phase-01` (OAuth Single-Flight Refresh & `401` Retry)

- **Phase:** `MAH-Phase-01`
- **Last Updated:** `2026-12-17`

---

## 1. `src/proxy/oauth.ts`

- **`inFlightOAuthRefreshes` (`Map<string, Promise<ResolvedServerAuth>>`):** Deduplicates concurrent OAuth 2.0 refresh / client-credentials token fetches within the same edge isolate for identical `(alias, tokenUrl, encrypted_oauth_tokens, forceRefresh)` keys, returning shallow-copied `secretsToRedact` arrays per caller.
- **`tryReadRotatedBundleFromD1(params)`:** Fallback helper invoked if `refreshAccessToken` fails. Queries `getMcpServerByAlias(db, alias)` and returns the decrypted fresh token bundle whenever another isolate rotated `encrypted_oauth_tokens` in D1 to a valid non-expiring token.
- **`resolveServerAuthHeader(params)`:** Extended with optional `forceRefresh?: boolean` (default `false`) to bypass cached valid access tokens when triggered by an early `401 Unauthorized` revocation.

---

## 2. `src/proxy/client.ts`

- **`isUnauthorizedRemoteError(error)`:** Detects HTTP `401` / `unauthorized` / `invalid_token` transport failures cleanly via case-insensitive regex.
- **`discoverRemoteMcpForRecord(params)` & `executeRemoteToolForRecord(params)`:** Added single-attempt OAuth 2.0 forced-refresh retry (`forceRefresh: true`) on transport `401` errors, keeping No-Auth/Bearer calls and secret redaction completely intact.
