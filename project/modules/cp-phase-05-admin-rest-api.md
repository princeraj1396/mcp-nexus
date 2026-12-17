# CP-Phase-05 Module Breakdown — Admin REST Control API & OAuth Callback

## 1. `src/admin/routes.ts` (`createAdminApiRoutes`)
Provides the authenticated JSON API and OAuth callback handler backed by D1, R2, and Web Crypto:
- **Session Guard:** Applies `requireAdminSession` middleware to `/api/admin/*`.
- **Overview & Gateway Metadata:** `GET /api/admin/overview` exposes gateway `/mcp`, `/sse`, and `/api/oauth/callback` URLs exclusively to signed-in admins.
- **Server & Group Management:** `GET /api/admin/servers`, `POST /api/admin/servers`, `PATCH /api/admin/servers/:alias`, `POST /api/admin/servers/:alias/test`, and `DELETE /api/admin/servers/:alias` handle all 3 auth modes (`none`, `bearer`, `oauth2`), group assignments, secret preservation on partial updates, SSRF URL validation, and live tool schema sync.
- **OAuth 2.0 Interactive Flow:** `POST /api/admin/servers/:alias/oauth/start` and `GET /api/oauth/callback` drive `authorization_code` (PKCE `S256` + one-time `oauth_states`) and `client_credentials` token issuance, encrypting tokens at rest in D1 and returning CSP-locked HTML confirmation.
- **Telemetry & Payload Inspection:** `GET /api/admin/logs` and `GET /api/admin/r2` surface `execution_logs` and paginated offloaded R2 outputs (`readR2Output`).

## 2. `src/index.ts` (Router Mount)
- Mounts `createAdminApiRoutes()` under `/` right after `/api/admin/{session,setup,login,logout}` so `/api/*` routes resolve cleanly prior to `/:secret/*` stealth validation.
