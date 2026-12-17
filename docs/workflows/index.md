# Common Workflows

## 1. Personal Panel + AI Chat Sync
1. Open `/admin` in your browser, sign in, and click **+ Add MCP** to connect a server (No Auth, Bearer, or OAuth 2.0) into a group such as **Work** or **DevTools**.
2. Ask your connected AI agent in chat (`list_mcps` -> `call_tool`): every server and OAuth 2.0 token authorized in `/admin` is immediately usable in AI chat.
3. Conversely, ask your AI agent to add/reorganize MCPs via `connect_mcp` or `edit_mcp`: reload `/admin` to see the updated groups and cached tools visually.

## 2. Connect an OAuth 2.0 Remote MCP Server
1. Open `/admin` -> **+ Add MCP** -> choose **OAuth 2.0** (`Authorization Code PKCE S256` or `Client Credentials`).
2. Copy the displayed callback URL (`<origin>/api/oauth/callback`) into your OAuth app settings.
3. Save and click **Authorize** to sign in; `mcp-nexus` verifies the one-time `state`, exchanges the code with PKCE `code_verifier`, encrypts the tokens at rest, and auto-refreshes tokens before expiry during AI `call_tool` runs.

## 3. Re-Organize Groups or Rename an Alias
- **In `/admin`:** Click **Edit** on a server row, update **Alias**, **Group**, or **Description**, and save.
- **In AI chat:** Call `edit_mcp` with `{ "alias": "old-name", "newAlias": "new-name", "group": "Work" }`.

## 4. Rotate or Clear Stored Credentials
- **Rotate Bearer token:** Pass a new `authHeader` in `connect_mcp` / `edit_mcp` (or enter a new header in `/admin` -> **Edit**; leaving it blank preserves the existing secret).
- **Clear auth (switch to No Auth):** Pass `"clearAuth": true` via MCP tool, or select the **No Auth** tab in `/admin` -> **Edit**.

## 5. Context-Safe Discovery & R2 Inspection
1. Call `list_mcps` with `{ "group": "Work", "includeSchemas": false }` for a lightweight overview.
2. When `call_tool` offloads >15,000 characters to R2, call `read_r2_output` (`key`, `offset`, `limit`) in chat or click **Inspect R2 Output** inside `/admin` -> **Activity & R2 Logs**.
