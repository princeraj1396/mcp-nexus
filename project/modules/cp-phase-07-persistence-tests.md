# CP-Phase-07 — Local Snapshot Persistence & Regression Tests Anatomy

- **Phase:** `CP-Phase-07`
- **Covered Files:** `server.ts`, `tests/oauth.test.ts`, `tests/admin.test.ts`, `tests/server.test.ts`, `tests/index.test.ts`

---

## 1. `server.ts` — Optional Local Snapshot Persistence

### Types & Interfaces
- `StoredR2Entry`: stores `{ value, size, httpMetadata?, customMetadata? }` for Node-mode in-memory R2 entries.
- `LocalSnapshotState`: versioned JSON snapshot schema `{ version: 1, nextServerId, nextLogId, servers, logs, r2 }`.
- `PersistenceCoordinator`: `{ initialState: LocalSnapshotState | null, scheduleSave: (snapshot: () => LocalSnapshotState) => void }`.

### Functions
- `initPersistence(dataFilePath?: string): Promise<PersistenceCoordinator>`
  - **When called:** During `buildNodeEnv()` on Node.js startup.
  - **Behavior:** Returns a no-op coordinator when `MCP_NEXUS_DATA_FILE` is empty, `"none"`, or `":memory:"`. Otherwise resolves the target path relative to `process.cwd()`, loads existing `version: 1` state if present, and returns a serialized `scheduleSave()` closure.
  - **Atomic & Permission-Hardened Writes:** Writes serialized JSON to `<resolvedPath>.<uuid>.tmp` (`0o600` mode inside `0o700` parent directory) and atomically replaces `<resolvedPath>` via `rename()`.
- `createInMemoryD1(initialState?, onMutate?)` & `createInMemoryR2(initialState?, onMutate?)`
  - Seed Maps/arrays from `initialState` when present and invoke `onMutate()` (`triggerSave`) after every `INSERT`/`UPDATE`/`DELETE` on `mcp_servers`, `execution_logs` append (capped at 500 rows), or R2 `put()`.

---

## 2. Automated Test Suite Additions (`tests/`)

| Test File | Tests | Scope Covered |
| --- | --- | --- |
| `tests/oauth.test.ts` | 5 | PKCE `S256` generation, OAuth URL SSRF guard, authorize URL formatting, code/client_credentials/refresh token exchange & secret redaction, `resolveServerAuthHeader` (`none`, `bearer`, `oauth2` auto-refresh + D1 update + missing consent) |
| `tests/admin.test.ts` | 3 | `/admin` CSP + zero secret leaks + `/` redirect vs API `404`; first-run `setup`, `login`, CSRF `Origin` `403`, rate-limit `429` + `Retry-After`, `logout`; server CRUD, filters, SSRF reject, PKCE `/oauth/start`, one-time `/api/oauth/callback` + replay `400`, live probe, logs, R2 read, delete |
| `tests/server.test.ts` | 5 | Legacy `connect_mcp`/`call_tool`/`list_mcps` compatibility plus `edit_mcp`, `list_mcps({ group })`, and OAuth-backed `call_tool` secret redaction |
| `tests/index.test.ts` | 6 | Public `/health`, `/:secret/mcp` + `/:secret/sse` auth/body caps, `/admin` headers/CSP, and browser `GET /` `302` redirect |

Total across the full Vitest suite: **8 files, 61 tests**.
