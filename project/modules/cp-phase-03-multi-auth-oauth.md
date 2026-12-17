# CP-Phase-03 Module Breakdown — Multi-Auth Proxy Engine & OAuth 2.0

## 1. `src/proxy/oauth.ts`
- `generatePkcePair()`: Produces cryptographically random `state`, `codeVerifier`, and `SHA-256` `base64url` `codeChallenge` using Web Crypto (`crypto.getRandomValues`, `crypto.subtle.digest`).
- `validateOAuthConfig(config)`: Validates `grantType` (`authorization_code` | `client_credentials`), `clientId`, and SSRF-checks `tokenUrl` and `authorizationUrl` via `validateRemoteMcpUrl`.
- `buildAuthorizationUrl({ config, redirectUri, state, codeChallenge })`: Builds an RFC 6749 / RFC 7636 PKCE `S256` authorize URL and calculates the 10-minute state expiry timestamp.
- `exchangeAuthorizationCode(...)`, `fetchClientCredentialsToken(...)`, `refreshAccessToken(...)`: Form-encoded OAuth 2.0 token requests sent via `createSafeFetch` with a `12s` `AbortController` timeout and secret redaction.
- `resolveServerAuthHeader({ db, record, encryptionKey })`: Resolves `"none"` (`undefined`), `"bearer"` (decrypted `encrypted_auth`), or `"oauth2"` (decrypts config/tokens, refreshes within `60s` of expiry or re-fetches `client_credentials`, encrypts and saves updated tokens to D1 via `updateOAuthTokens`, returns `authHeader` + `secretsToRedact`).

## 2. `src/proxy/client.ts` (Record-Aware Wrappers)
- `discoverRemoteMcpForRecord({ db, record, encryptionKey })`: Resolves record-level multi-auth credentials and runs `discoverRemoteMcp`, redacting any resolved tokens/secrets if discovery fails.
- `executeRemoteToolForRecord({ db, record, encryptionKey, toolName, args })`: Resolves record-level multi-auth credentials, runs `executeRemoteTool`, and returns `{ result, secretsToRedact }` while redacting secrets on error.
