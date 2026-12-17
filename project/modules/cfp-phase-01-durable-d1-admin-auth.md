# CFP-Phase-01 — Durable D1 Admin Auth (`admin_config`) Anatomy

- **Phase:** `CFP-Phase-01`
- **Covered Files:** `schema.sql`, `src/types.ts`, `src/storage/d1.ts`, `src/admin/auth.ts`, `server.ts`

---

## 1. `schema.sql` & `src/types.ts`
- **`admin_config` table:** Enforces singleton configuration (`id INTEGER PRIMARY KEY CHECK (id = 1)`) storing `{ id, username, password_hash, created_at, updated_at }` (PBKDF2-SHA256 hash; never plaintext password).
- **`AdminConfigRecord` (`src/types.ts`):** Typed D1 row representation imported by `src/storage/d1.ts` and `server.ts`.

## 2. `src/storage/d1.ts`
- **`getAdminConfig(db: D1Database): Promise<AdminConfigRecord | null>`:** Queries `WHERE id = 1 LIMIT 1` and returns `null` safely if empty or if `admin_config` is absent on an unmigrated DB (`CFP-EH-01`).
- **`saveAdminConfigIfEmpty(db: D1Database, username: string, passwordHash: string): Promise<"created" | "exists" | "unavailable">`:** Executes `INSERT INTO admin_config ... ON CONFLICT (id) DO NOTHING`. Returns `"created"` when inserted, `"exists"` if already claimed (`CFP-EH-02`), or `"unavailable"` on missing table/stub SQL.

## 3. `src/admin/auth.ts`
- **`getConfiguredAdminCredentials(env: Env)`:** Converted to async lookup in order: (1) `env.ADMIN_PASSWORD` (`mode: "env"`), (2) `getAdminConfig(env.DB)` (`mode: "claimed"`), (3) `claimedCredentials` Map fallback (`mode: "claimed"`), (4) `ALLOW_ADMIN_SETUP === "true"` (`mode: "setup_required"`), (5) `mode: "unconfigured"`.
- **`handleAdminSetup(c)`:** Persists PBKDF2 hash via `saveAdminConfigIfEmpty`, rejects `"exists"` with `409`, updates `claimedCredentials` cache, and issues the HMAC-SHA256 `HttpOnly` cookie.
- **`handleAdminSession(c)` & `handleAdminLogin(c)`:** Await `getConfiguredAdminCredentials(c.env)` identically across Node and serverless edge isolates.
