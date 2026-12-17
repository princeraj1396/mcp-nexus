# CP-Phase-01 Module Breakdown — Schema, Domain Types & Group/OAuth/Logs D1 Storage

This document records the internal anatomy of the modules updated in `CP-Phase-01`.

## 1. `schema.sql`
- **`mcp_servers`**: Stores registered remote MCP servers with group organization (`group_name`), operator notes (`description`), auth discriminator (`auth_type`), encrypted static credentials (`encrypted_auth`), encrypted OAuth 2.0 client config (`encrypted_oauth_config`), encrypted OAuth 2.0 tokens (`encrypted_oauth_tokens`), token expiry (`oauth_expires_at`), and cached tool JSON (`tools_cache`).
- **`oauth_states`**: Ephemeral PKCE state table (`state`, `alias`, `code_verifier`, `redirect_uri`, `expires_at`) protecting `/api/oauth/callback` against CSRF and replay attacks.
- **`execution_logs`**: Audit log of remote `call_tool` executions (`alias`, `tool_name`, `status`, `duration_ms`, `r2_output_key`, `error_message`, `created_at`).

## 2. `src/types.ts`
- `AuthType`: `"none" | "bearer" | "oauth2"`.
- `OAuth2GrantType`: `"authorization_code" | "client_credentials"`.
- `OAuthStatus`: `"not_applicable" | "pending" | "connected" | "expired"`.
- `OAuth2Config` & `OAuth2TokenBundle`: Encrypted-at-rest structures serialized to JSON before AES-256-GCM encryption.
- `McpGroupSummary`, `ExecutionLogRecord`, `OAuthStateRecord`: Public and internal records for the Admin API and OAuth engine.

## 3. `src/storage/d1.ts`
- `normalizeGroupName(group?)`: Normalizes whitespace, defaults empty input to `"General"`, and enforces `1..40` safe characters.
- `upsertMcpServer(db, params)`: Parameterized upsert supporting both the 5-argument meta-tool contract and extended group/auth/OAuth columns.
- `updateMcpServerMeta(db, alias, patch)`: Whitelisted parameterized `UPDATE` supporting alias rename, group move, description/URL/transport/auth changes, and tool cache updates.
- `updateOAuthTokens(db, alias, encryptedOAuthTokens, oauthExpiresAt)`: Saves refreshed or newly exchanged encrypted OAuth tokens.
- `listMcpServers(db, filter?)`: Projects public metadata + `has_auth` + computed `oauth_status` without ever selecting encrypted secrets.
- `listGroups(db)`: Aggregates active server counts per `group_name`.
- `listExecutionLogs(db, options?)`: Paginated, parameterized reader for recent execution logs (`1..200`, default `50`).
- `saveOAuthState(db, record)` / `consumeOAuthState(db, state)`: Single-use PKCE state persistence with automatic expiration cleanup.
