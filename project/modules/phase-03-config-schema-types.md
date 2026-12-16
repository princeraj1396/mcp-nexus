# Module Map — Phase 3 (Config, Schema & `src/types.ts`)

## Configuration & Infrastructure Files
- **`package.json`**: ESM project manifest (`"type": "module"`), scripts (`dev`, `deploy`, `typecheck`, `db:init:local`, `db:init:remote`), runtime deps (`hono`, `@modelcontextprotocol/sdk`, `zod`), dev deps (`wrangler`, `typescript`, `@cloudflare/workers-types`).
- **`tsconfig.json`**: Strict TypeScript compiler configuration targeting `ES2022` / `ESNext` with `Bundler` resolution and `@cloudflare/workers-types`, scoping compilation to `src/**/*.ts`.
- **`wrangler.toml`**: Cloudflare Worker config (`name = "mcp-nexus"`, `main = "src/index.ts"`, `compatibility_date = "2025-03-01"`, `compatibility_flags = ["nodejs_compat"]`), D1 binding `DB` (`mcp-nexus-db`), and R2 binding `STORAGE` (`mcp-nexus-storage`).
- **`schema.sql`**: SQLite DDL defining `mcp_servers`, `execution_logs`, `idx_mcp_servers_alias`, and `idx_execution_logs_created_at`.

## Shared TypeScript Types (`src/types.ts`)
- **`Env`**: Cloudflare Worker environment bindings (`DB: D1Database`, `STORAGE: R2Bucket`, `SECRET_SLUG: string`, `ENCRYPTION_KEY: string`).
- **`TransportType`**: `"streamable-http" | "sse" | "auto"`.
- **`CachedToolSchema`**: Serialized remote tool definition (`name`, optional `description`, `inputSchema`).
- **`McpServerRecord`**: Exact D1 row shape for `mcp_servers`.
- **`McpServerPublicInfo`**: Safe public view of a server without `encrypted_auth`, including `has_auth` and parsed `tools: CachedToolSchema[]`.
- **`ExecutionLogInput`**: Insert payload shape for `execution_logs`.
- **`ProxyToolCallResult`**: Normalized remote tool execution result (`content`, optional `isError`, `rawText`).
