import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { mkdtemp, readFile, rm, stat, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { onRequest } from "../functions/[[path]]";
import {
  inferProjectNameFromUrl,
  runCloudflareAutoSetup,
  splitSqlStatements,
} from "../scripts/cf-auto-setup.mjs";
import { buildPagesOutput } from "../scripts/cf-build-pages.mjs";
import { buildPagesDeployArgs } from "../scripts/cf-deploy-pages.mjs";
import { buildNodeEnv, createInMemoryD1, initPersistence } from "../server";
import { createMasterMcpServer } from "../src/server";
import { APP_VERSION, type AdminConfigRecord, type Env } from "../src/types";

function formatSqlTimestamp(date: Date = new Date()): string {
  return date.toISOString().replace("T", " ").slice(0, 19);
}

function createPersistentAdminD1() {
  let adminRow: AdminConfigRecord | null = null;

  const db = {
    prepare(sql: string) {
      let bound: unknown[] = [];
      const stmt = {
        bind(...values: unknown[]) {
          bound = values;
          return stmt;
        },
        async run() {
          if (sql.includes("INSERT INTO admin_config")) {
            if (adminRow) {
              return { success: true, meta: { changes: 0 } };
            }
            const [username, passwordHash] = bound as [string, string];
            const now = formatSqlTimestamp();
            adminRow = {
              id: 1,
              username,
              password_hash: passwordHash,
              created_at: now,
              updated_at: now,
            };
            return { success: true, meta: { changes: 1 } };
          }
          return { success: true, meta: { changes: 0 } };
        },
        async first() {
          if (sql.includes("FROM admin_config")) {
            return adminRow ? { ...adminRow } : null;
          }
          return null;
        },
        async all() {
          return { results: [] };
        },
      };
      return stmt;
    },
  } as unknown as D1Database;

  return {
    db,
    getAdminRow: () => adminRow,
  };
}

function createPagesEnv(overrides?: Partial<Env>): Env {
  return {
    DB: createPersistentAdminD1().db,
    STORAGE: {} as R2Bucket,
    SECRET_SLUG: "pages-secret-slug-12345",
    ENCRYPTION_KEY: "pages-encryption-key-abcdef",
    ...overrides,
  };
}

async function callPages(
  url: string,
  init: RequestInit | undefined,
  env: Env,
): Promise<Response> {
  return onRequest({
    request: new Request(url, init),
    env: env as Partial<Env> & Record<string, unknown>,
  });
}

describe("Cloudflare Pages Adapter, Durable D1 Admin Auth & Auto-Setup", () => {
  const tempDirs: string[] = [];

  afterEach(async () => {
    vi.resetModules();
    while (tempDirs.length > 0) {
      const dir = tempDirs.pop();
      if (dir) {
        await rm(dir, { recursive: true, force: true });
      }
    }
  });

  it("routes /health, /admin, browser /, JSON /, and /:secret/mcp via functions/[[path]].ts", async () => {
    const env = createPagesEnv({ ADMIN_PASSWORD: "pages-admin-password" });

    const healthRes = await callPages("https://gateway.pages.dev/health", undefined, env);
    expect(healthRes.status).toBe(200);
    expect(await healthRes.json()).toEqual({ status: "ok", service: "mcp-nexus" });

    const adminRes = await callPages("https://gateway.pages.dev/admin", undefined, env);
    expect(adminRes.status).toBe(200);
    expect(adminRes.headers.get("content-security-policy")).toContain("default-src 'self'");
    const adminHtml = await adminRes.text();
    expect(adminHtml).not.toContain(env.SECRET_SLUG);
    expect(adminHtml).not.toContain(env.ENCRYPTION_KEY);
    expect(adminHtml).not.toContain(env.ADMIN_PASSWORD ?? "");

    const browserRoot = await callPages(
      "https://gateway.pages.dev/",
      { headers: { accept: "text/html,application/xhtml+xml" } },
      env,
    );
    expect(browserRoot.status).toBe(302);
    expect(browserRoot.headers.get("location")).toBe("/admin");

    const apiRoot = await callPages(
      "https://gateway.pages.dev/",
      { headers: { accept: "application/json" } },
      env,
    );
    expect(apiRoot.status).toBe(404);

    const wrongSecret = await callPages(
      "https://gateway.pages.dev/wrong-slug/mcp",
      { method: "POST" },
      env,
    );
    expect(wrongSecret.status).toBe(404);

    const validMcp = await callPages(
      `https://gateway.pages.dev/${env.SECRET_SLUG}/mcp`,
      {
        method: "POST",
        headers: {
          "content-type": "application/json",
          accept: "application/json, text/event-stream",
        },
        body: JSON.stringify({
          jsonrpc: "2.0",
          id: 1,
          method: "initialize",
          params: {
            protocolVersion: "2025-03-26",
            capabilities: {},
            clientInfo: { name: "pages-test", version: "1.0.0" },
          },
        }),
      },
      env,
    );
    expect(validMcp.status).toBe(200);
    const mcpBody = await validMcp.text();
    expect(mcpBody).toContain("mcp-nexus");
    expect(mcpBody).toContain(APP_VERSION);
  });

  it("persists first-run admin setup in D1 admin_config across fresh isolate cold starts", async () => {
    const persistent = createPersistentAdminD1();
    const baseEnv: Env = {
      DB: persistent.db,
      STORAGE: {} as R2Bucket,
      SECRET_SLUG: "durable-pages-slug-001",
      ENCRYPTION_KEY: "durable-pages-enc-key-001",
      ALLOW_ADMIN_SETUP: "true",
    };

    const initialSession = await callPages(
      "https://gateway.pages.dev/api/admin/session",
      undefined,
      baseEnv,
    );
    expect(await initialSession.json()).toEqual({
      authenticated: false,
      username: null,
      setupRequired: true,
      configured: true,
    });

    const setupRes = await callPages(
      "https://gateway.pages.dev/api/admin/setup",
      {
        method: "POST",
        headers: {
          "content-type": "application/json",
          host: "gateway.pages.dev",
          origin: "https://gateway.pages.dev",
        },
        body: JSON.stringify({
          username: "cf-owner",
          password: "ColdStartPassword!99",
        }),
      },
      baseEnv,
    );
    expect(setupRes.status).toBe(200);
    expect(setupRes.headers.get("set-cookie")).toContain("mcp_nexus_admin=");
    expect(persistent.getAdminRow()?.username).toBe("cf-owner");

    // Simulate a fresh Cloudflare isolate cold start (module-level RAM cleared)
    vi.resetModules();
    const freshMod = await import("../functions/[[path]]");
    const callFreshIsolate = (url: string, init: RequestInit | undefined, env: Env) =>
      freshMod.onRequest({
        request: new Request(url, init),
        env: env as Partial<Env> & Record<string, unknown>,
      });

    const coldSession = await callFreshIsolate(
      "https://gateway.pages.dev/api/admin/session",
      undefined,
      baseEnv,
    );
    expect(await coldSession.json()).toEqual({
      authenticated: false,
      username: null,
      setupRequired: false,
      configured: true,
    });

    const duplicateSetup = await callFreshIsolate(
      "https://gateway.pages.dev/api/admin/setup",
      {
        method: "POST",
        headers: {
          "content-type": "application/json",
          host: "gateway.pages.dev",
          origin: "https://gateway.pages.dev",
        },
        body: JSON.stringify({
          username: "attacker",
          password: "HijackPassword!99",
        }),
      },
      baseEnv,
    );
    expect(duplicateSetup.status).toBe(409);

    const wrongLogin = await callFreshIsolate(
      "https://gateway.pages.dev/api/admin/login",
      {
        method: "POST",
        headers: {
          "content-type": "application/json",
          host: "gateway.pages.dev",
          origin: "https://gateway.pages.dev",
        },
        body: JSON.stringify({
          username: "cf-owner",
          password: "WrongPassword!99",
        }),
      },
      baseEnv,
    );
    expect(wrongLogin.status).toBe(401);

    const coldLogin = await callFreshIsolate(
      "https://gateway.pages.dev/api/admin/login",
      {
        method: "POST",
        headers: {
          "content-type": "application/json",
          host: "gateway.pages.dev",
          origin: "https://gateway.pages.dev",
        },
        body: JSON.stringify({
          username: "cf-owner",
          password: "ColdStartPassword!99",
        }),
      },
      baseEnv,
    );
    expect(coldLogin.status).toBe(200);
    expect(coldLogin.headers.get("set-cookie")).toContain("mcp_nexus_admin=");

    // Static env.ADMIN_PASSWORD continues to take #1 priority when configured
    const envOverrideLogin = await callFreshIsolate(
      "https://gateway.pages.dev/api/admin/login",
      {
        method: "POST",
        headers: {
          "content-type": "application/json",
          host: "gateway.pages.dev",
          origin: "https://gateway.pages.dev",
        },
        body: JSON.stringify({
          username: "root-override",
          password: "EnvOverridePassword!1",
        }),
      },
      {
        ...baseEnv,
        ADMIN_USERNAME: "root-override",
        ADMIN_PASSWORD: "EnvOverridePassword!1",
      },
    );
    expect(envOverrideLogin.status).toBe(200);
  });

  it("prepares dist/_routes.json and removes dist/index.html via cf-build-pages.mjs", async () => {
    const tmpDir = await mkdtemp(path.join(os.tmpdir(), "mcp-nexus-pages-dist-"));
    tempDirs.push(tmpDir);

    const staleIndex = path.join(tmpDir, "index.html");
    await writeFile(staleIndex, "<html><body>stale</body></html>", "utf8");

    const result = await buildPagesOutput({ outDir: tmpDir });
    const routesRaw = await readFile(result.routesFile, "utf8");
    expect(JSON.parse(routesRaw)).toEqual({
      version: 1,
      include: ["/*"],
      exclude: [],
    });

    const keepRaw = await readFile(result.keepFile, "utf8");
    expect(keepRaw).toContain("functions/[[path]].ts");

    await expect(stat(staleIndex)).rejects.toThrow();
  });

  it("skips cleanly without CF credentials and redacts API tokens on partial/auth failures", async () => {
    const logs: string[] = [];
    const logger = {
      log: (msg: string) => logs.push(msg),
    };

    const skipped = await runCloudflareAutoSetup({
      env: {},
      logger,
    });
    expect(skipped).toEqual({ skipped: true, reason: "missing_credentials" });
    expect(logs[0]).toContain("skipping remote provisioning");

    await expect(
      runCloudflareAutoSetup({
        env: { CLOUDFLARE_API_TOKEN: "cf-super-secret-token-xyz" },
        logger,
      }),
    ).rejects.toThrow("CLOUDFLARE_ACCOUNT_ID");

    const mockAuthFailFetch = vi.fn(async () => {
      return new Response(
        JSON.stringify({
          success: false,
          errors: [{ code: 10000, message: "Bad token cf-super-secret-token-xyz" }],
        }),
        { status: 403, headers: { "content-type": "application/json" } },
      );
    });

    let capturedError = "";
    try {
      await runCloudflareAutoSetup({
        env: {
          CLOUDFLARE_API_TOKEN: "cf-super-secret-token-xyz",
          CLOUDFLARE_ACCOUNT_ID: "acc-12345",
        },
        fetchImpl: mockAuthFailFetch,
        logger,
        retryDelayMs: 0,
      });
    } catch (err) {
      capturedError = err instanceof Error ? err.message : String(err);
    }

    expect(capturedError).toContain("403");
    expect(capturedError).toContain("[REDACTED]");
    expect(capturedError).not.toContain("cf-super-secret-token-xyz");
  });

  it("creates D1 & R2 once on build #1, preserves existing secrets & reuses resources on rebuild #2, and upgrades missing columns", async () => {
    const tmpProject = await mkdtemp(path.join(os.tmpdir(), "mcp-nexus-autosetup-"));
    tempDirs.push(tmpProject);

    const schemaContent = await readFile(path.resolve(process.cwd(), "schema.sql"), "utf8");
    const wranglerContent = await readFile(path.resolve(process.cwd(), "wrangler.toml"), "utf8");
    await writeFile(path.join(tmpProject, "schema.sql"), schemaContent, "utf8");
    await writeFile(path.join(tmpProject, "wrangler.toml"), wranglerContent, "utf8");

    const parsedStatements = splitSqlStatements(schemaContent);
    expect(parsedStatements).toHaveLength(11);
    expect(parsedStatements.some((s) => s.includes("CREATE TABLE IF NOT EXISTS admin_config"))).toBe(true);
    expect(parsedStatements.some((s) => s.includes("CREATE TABLE IF NOT EXISTS mcp_groups"))).toBe(true);
    expect(parsedStatements.some((s) => s.includes("CREATE TABLE IF NOT EXISTS gateway_settings"))).toBe(true);
    expect(parsedStatements.some((s) => s.includes("idx_mcp_servers_short_id"))).toBe(true);

    // Simulated remote Cloudflare account state
    const cfState = {
      d1Databases: [] as Array<{ uuid: string; name: string }>,
      executedSql: [] as string[],
      r2Buckets: new Set<string>(),
      pagesProject: null as null | {
        name: string;
        production_branch: string;
        deployment_configs: {
          production: {
            compatibility_date?: string;
            compatibility_flags?: string[];
            d1_databases: Record<string, { id: string }>;
            r2_buckets: Record<string, { name: string }>;
            env_vars: Record<string, { type: string; value: string }>;
          };
          preview: {
            compatibility_date?: string;
            compatibility_flags?: string[];
            d1_databases: Record<string, { id: string }>;
            r2_buckets: Record<string, { name: string }>;
            env_vars: Record<string, { type: string; value: string }>;
          };
        };
      },
      calls: [] as Array<{ method: string; path: string }>,
    };

    const existingSchemaCols = [
      "id",
      "alias",
      "short_id",
      "group_name",
      "description",
      "ai_instruction",
      "url",
      "transport_type",
      "auth_type",
      "encrypted_auth",
      "encrypted_oauth_config",
      "encrypted_oauth_tokens",
      "oauth_expires_at",
      "tools_cache",
      "status",
      "created_at",
      "updated_at",
    ];

    const mockFetch = vi.fn(async (rawUrl: string, init?: RequestInit) => {
      const url = new URL(rawUrl);
      const rel = url.pathname.replace(/^\/client\/v4\/accounts\/acc-test-001/, "");
      const method = (init?.method ?? "GET").toUpperCase();
      const body = init?.body ? JSON.parse(String(init.body)) : undefined;
      cfState.calls.push({ method, path: rel });

      if (method === "GET" && rel === "/d1/database") {
        const name = url.searchParams.get("name");
        const found = cfState.d1Databases.filter((d) => d.name === name);
        return new Response(JSON.stringify({ success: true, result: found }), {
          status: 200,
          headers: { "content-type": "application/json" },
        });
      }

      if (method === "POST" && rel === "/d1/database") {
        const created = { uuid: "d1-uuid-0001", name: String(body.name) };
        cfState.d1Databases.push(created);
        return new Response(JSON.stringify({ success: true, result: created }), {
          status: 200,
          headers: { "content-type": "application/json" },
        });
      }

      if (method === "POST" && rel === "/d1/database/d1-uuid-0001/query") {
        const sql = String(body.sql);
        cfState.executedSql.push(sql);
        if (sql.startsWith("PRAGMA table_info(mcp_servers)")) {
          return new Response(
            JSON.stringify({
              success: true,
              result: [{ results: existingSchemaCols.map((name) => ({ name })) }],
            }),
            { status: 200, headers: { "content-type": "application/json" } },
          );
        }
        const alterMatch = sql.match(/^ALTER TABLE mcp_servers ADD COLUMN (\w+)\b/i);
        if (alterMatch && alterMatch[1] && !existingSchemaCols.includes(alterMatch[1])) {
          existingSchemaCols.push(alterMatch[1]);
        }
        const indexMatch = sql.match(
          /^CREATE\s+(?:UNIQUE\s+)?INDEX\s+IF\s+NOT\s+EXISTS\s+\w+\s+ON\s+mcp_servers\s*\((\w+)\)/i,
        );
        if (
          indexMatch &&
          indexMatch[1] &&
          existingSchemaCols.length > 0 &&
          !existingSchemaCols.includes(indexMatch[1])
        ) {
          return new Response(
            JSON.stringify({
              success: false,
              errors: [
                {
                  code: 7500,
                  message: `no such column: ${indexMatch[1]} at offset 77: SQLITE_ERROR`,
                },
              ],
            }),
            { status: 400, headers: { "content-type": "application/json" } },
          );
        }
        return new Response(JSON.stringify({ success: true, result: [{ results: [] }] }), {
          status: 200,
          headers: { "content-type": "application/json" },
        });
      }

      if (method === "GET" && rel.startsWith("/r2/buckets/")) {
        const name = decodeURIComponent(rel.replace("/r2/buckets/", ""));
        if (!cfState.r2Buckets.has(name)) {
          return new Response(JSON.stringify({ success: false }), { status: 404 });
        }
        return new Response(JSON.stringify({ success: true, result: { name } }), {
          status: 200,
          headers: { "content-type": "application/json" },
        });
      }

      if (method === "POST" && rel === "/r2/buckets") {
        cfState.r2Buckets.add(String(body.name));
        return new Response(JSON.stringify({ success: true, result: { name: body.name } }), {
          status: 200,
          headers: { "content-type": "application/json" },
        });
      }

      if (method === "GET" && rel === "/pages/projects/mcp-nexus") {
        if (!cfState.pagesProject) {
          return new Response(JSON.stringify({ success: false }), { status: 404 });
        }
        return new Response(
          JSON.stringify({ success: true, result: cfState.pagesProject }),
          { status: 200, headers: { "content-type": "application/json" } },
        );
      }

      if (method === "POST" && rel === "/pages/projects") {
        cfState.pagesProject = {
          name: String(body.name),
          production_branch: String(body.production_branch),
          deployment_configs: {
            production: { d1_databases: {}, r2_buckets: {}, env_vars: {} },
            preview: { d1_databases: {}, r2_buckets: {}, env_vars: {} },
          },
        };
        return new Response(
          JSON.stringify({ success: true, result: cfState.pagesProject }),
          { status: 200, headers: { "content-type": "application/json" } },
        );
      }

      if (method === "PATCH" && rel === "/pages/projects/mcp-nexus") {
        for (const envKey of ["production", "preview"] as const) {
          const patch = body.deployment_configs?.[envKey];
          if (!patch || !cfState.pagesProject) continue;
          const target = cfState.pagesProject.deployment_configs[envKey];
          if (patch.compatibility_date) {
            target.compatibility_date = patch.compatibility_date;
          }
          if (Array.isArray(patch.compatibility_flags)) {
            target.compatibility_flags = patch.compatibility_flags;
          }
          if (patch.d1_databases) {
            target.d1_databases = { ...target.d1_databases, ...patch.d1_databases };
          }
          if (patch.r2_buckets) {
            target.r2_buckets = { ...target.r2_buckets, ...patch.r2_buckets };
          }
          if (patch.env_vars) {
            target.env_vars = { ...target.env_vars, ...patch.env_vars };
          }
        }
        return new Response(
          JSON.stringify({ success: true, result: cfState.pagesProject }),
          { status: 200, headers: { "content-type": "application/json" } },
        );
      }

      return new Response(JSON.stringify({ success: false }), { status: 404 });
    });

    const run1Logs: string[] = [];
    const run1 = await runCloudflareAutoSetup({
      cwd: tmpProject,
      env: {
        CLOUDFLARE_API_TOKEN: "cf-token-live-001",
        CLOUDFLARE_ACCOUNT_ID: "acc-test-001",
      },
      fetchImpl: mockFetch,
      logger: { log: (m: string) => run1Logs.push(m) },
      retryDelayMs: 0,
    });

    expect(run1.skipped).toBe(false);
    expect(run1.d1).toEqual({ uuid: "d1-uuid-0001", name: "mcp-nexus-db", created: true });
    expect(run1.r2).toEqual({ name: "mcp-nexus-storage", created: true });
    expect(run1.pages?.patched).toBe(true);
    expect(run1.pages?.addedKeys).toEqual(
      expect.arrayContaining([
        "SECRET_SLUG",
        "ENCRYPTION_KEY",
        "ALLOW_ADMIN_SETUP",
        "ADMIN_USERNAME",
      ]),
    );

    const firstProdVars = cfState.pagesProject?.deployment_configs.production.env_vars;
    expect(firstProdVars?.SECRET_SLUG.type).toBe("secret_text");
    expect(firstProdVars?.ENCRYPTION_KEY.type).toBe("secret_text");
    expect(firstProdVars?.ALLOW_ADMIN_SETUP).toEqual({ type: "plain_text", value: "true" });
    expect(firstProdVars?.SECRET_SLUG.value).toMatch(/^[a-f0-9]{32}$/);
    expect(firstProdVars?.ENCRYPTION_KEY.value.length).toBeGreaterThanOrEqual(32);

    // Confirm secrets were never written into wrangler.pages.toml or stdout logs
    const pagesToml = await readFile(path.join(tmpProject, "wrangler.pages.toml"), "utf8");
    expect(pagesToml).toContain('database_id = "d1-uuid-0001"');
    expect(pagesToml).toContain('bucket_name = "mcp-nexus-storage"');
    expect(pagesToml).not.toContain(firstProdVars!.SECRET_SLUG.value);
    expect(pagesToml).not.toContain(firstProdVars!.ENCRYPTION_KEY.value);
    expect(run1Logs.join("\n")).not.toContain(firstProdVars!.SECRET_SLUG.value);
    expect(run1Logs.join("\n")).not.toContain(firstProdVars!.ENCRYPTION_KEY.value);

    // Simulate Cloudflare returning redacted secret values (empty string "") & operator adding ADMIN_PASSWORD before Run #2
    const savedSlug = firstProdVars!.SECRET_SLUG.value;
    const savedEnc = firstProdVars!.ENCRYPTION_KEY.value;
    cfState.pagesProject!.deployment_configs.production.env_vars.ADMIN_PASSWORD = {
      type: "secret_text",
      value: "",
    };
    cfState.pagesProject!.deployment_configs.preview.env_vars.ADMIN_PASSWORD = {
      type: "secret_text",
      value: "",
    };

    // Reset call counters and execute Run #2 (rebuild/redeploy)
    cfState.calls.length = 0;
    const run2 = await runCloudflareAutoSetup({
      cwd: tmpProject,
      env: {
        CLOUDFLARE_API_TOKEN: "cf-token-live-001",
        CLOUDFLARE_ACCOUNT_ID: "acc-test-001",
        // Even if operator passes different values or omits them on rebuild, existing secrets stay intact!
        SECRET_SLUG: "should-not-overwrite-existing-slug",
        ENCRYPTION_KEY: "should-not-overwrite-existing-key",
        ADMIN_PASSWORD: "should-not-overwrite-existing-pw",
      },
      fetchImpl: mockFetch,
      logger: { log: () => undefined },
      retryDelayMs: 0,
    });

    expect(run2.skipped).toBe(false);
    expect(run2.d1).toEqual({ uuid: "d1-uuid-0001", name: "mcp-nexus-db", created: false });
    expect(run2.r2).toEqual({ name: "mcp-nexus-storage", created: false });
    expect(run2.pages?.projectCreated).toBe(false);
    expect(run2.pages?.patched).toBe(false);
    expect(run2.pages?.addedKeys).toEqual([]);

    // Zero mutating creation/patch calls on rebuild
    expect(cfState.calls.filter((c) => c.method === "POST" && c.path === "/d1/database")).toHaveLength(0);
    expect(cfState.calls.filter((c) => c.method === "POST" && c.path === "/r2/buckets")).toHaveLength(0);
    expect(cfState.calls.filter((c) => c.method === "POST" && c.path === "/pages/projects")).toHaveLength(0);
    expect(cfState.calls.filter((c) => c.method === "PATCH")).toHaveLength(0);

    // Original credentials remain untouched
    expect(cfState.pagesProject?.deployment_configs.production.env_vars.SECRET_SLUG.value).toBe(savedSlug);
    expect(cfState.pagesProject?.deployment_configs.production.env_vars.ENCRYPTION_KEY.value).toBe(savedEnc);

    // Legacy D1 column upgrade check: simulate older table missing CP-Phase-01 columns
    existingSchemaCols.splice(0, existingSchemaCols.length, "id", "alias", "url", "transport_type", "encrypted_auth", "tools_cache");
    cfState.executedSql.length = 0;

    const run3Upgrade = await runCloudflareAutoSetup({
      cwd: tmpProject,
      env: {
        CLOUDFLARE_API_TOKEN: "cf-token-live-001",
        CLOUDFLARE_ACCOUNT_ID: "acc-test-001",
      },
      fetchImpl: mockFetch,
      logger: { log: () => undefined },
      retryDelayMs: 0,
    });

    expect(run3Upgrade.schemaResult?.upgradedColumns).toBe(8);
    expect(
      cfState.executedSql.filter((q) => q.startsWith("ALTER TABLE mcp_servers ADD COLUMN")),
    ).toHaveLength(8);
    expect(cfState.executedSql).toContain(
      "CREATE INDEX IF NOT EXISTS idx_mcp_servers_group ON mcp_servers (group_name);",
    );
    expect(cfState.executedSql).toContain(
      "CREATE UNIQUE INDEX IF NOT EXISTS idx_mcp_servers_short_id ON mcp_servers (short_id);",
    );
    const alterShortIdIdx = cfState.executedSql.findIndex((q) =>
      q.startsWith("ALTER TABLE mcp_servers ADD COLUMN short_id"),
    );
    const createShortIdIdx = cfState.executedSql.findIndex((q) =>
      q.includes("idx_mcp_servers_short_id"),
    );
    expect(alterShortIdIdx).toBeGreaterThan(-1);
    expect(createShortIdIdx).toBeGreaterThan(alterShortIdIdx);
  });

  it("infers project names from production & preview .pages.dev URLs and builds wrangler deploy args without --config", () => {
    expect(inferProjectNameFromUrl("https://mcp-nexus.pages.dev")).toBe("mcp-nexus");
    expect(inferProjectNameFromUrl("https://6b3e1f2a.mcp-nexus.pages.dev")).toBe("mcp-nexus");
    expect(inferProjectNameFromUrl("https://gateway.customdomain.example")).toBeNull();
    expect(inferProjectNameFromUrl("not-a-url")).toBeNull();

    const prodArgs = buildPagesDeployArgs({ projectName: "mcp-nexus" });
    expect(prodArgs).toEqual(["pages", "deploy", "dist", "--project-name", "mcp-nexus"]);
    expect(prodArgs).not.toContain("--config");

    const previewArgs = buildPagesDeployArgs({
      projectName: "mcp-nexus",
      outDir: "dist",
      branch: "feature/test",
    });
    expect(previewArgs).toEqual([
      "pages",
      "deploy",
      "dist",
      "--project-name",
      "mcp-nexus",
      "--branch",
      "feature/test",
    ]);
    expect(previewArgs).not.toContain("--config");
  });

  it("paginates D1 listings, merges nodejs_compat flags non-destructively, and blocks mismatched cross-env ENCRYPTION_KEY", async () => {
    const tmpProject = await mkdtemp(path.join(os.tmpdir(), "mcp-nexus-pfr1-"));
    tempDirs.push(tmpProject);
    const schemaContent = await readFile(path.resolve(process.cwd(), "schema.sql"), "utf8");
    const wranglerContent = await readFile(path.resolve(process.cwd(), "wrangler.toml"), "utf8");
    await writeFile(path.join(tmpProject, "schema.sql"), schemaContent, "utf8");
    await writeFile(path.join(tmpProject, "wrangler.toml"), wranglerContent, "utf8");

    const existingProjectState = {
      name: "mcp-nexus",
      production_branch: "main",
      deployment_configs: {
        production: {
          compatibility_date: "2024-11-01",
          compatibility_flags: ["streams_enable_constructors"],
          d1_databases: { DB: { id: "d1-page2-uuid" } },
          r2_buckets: { STORAGE: { name: "mcp-nexus-storage" } },
          env_vars: {
            SECRET_SLUG: { type: "secret_text", value: "" },
            ENCRYPTION_KEY: { type: "secret_text", value: "" },
          },
        },
        preview: {
          compatibility_flags: [],
          d1_databases: { DB: { id: "d1-page2-uuid" } },
          r2_buckets: { STORAGE: { name: "mcp-nexus-storage" } },
          env_vars: {
            SECRET_SLUG: { type: "secret_text", value: "" },
            ENCRYPTION_KEY: { type: "secret_text", value: "" },
          },
        },
      },
    };

    const paginatedFetch = vi.fn(async (rawUrl: string, init?: RequestInit) => {
      const url = new URL(rawUrl);
      const rel = url.pathname.replace(/^\/client\/v4\/accounts\/acc-test-002/, "");
      const method = (init?.method ?? "GET").toUpperCase();
      const body = init?.body ? JSON.parse(String(init.body)) : undefined;

      if (method === "GET" && rel === "/d1/database") {
        const page = Number(url.searchParams.get("page") ?? "1");
        const result =
          page === 1
            ? Array.from({ length: 100 }, (_, i) => ({
                uuid: `other-${i}`,
                name: `mcp-nexus-db-extra-${i}`,
              }))
            : [{ uuid: "d1-page2-uuid", name: "mcp-nexus-db" }];
        return new Response(
          JSON.stringify({
            success: true,
            result,
            result_info: { page, total_pages: 2 },
          }),
          { status: 200, headers: { "content-type": "application/json" } },
        );
      }

      if (method === "POST" && rel === "/d1/database/d1-page2-uuid/query") {
        const sql = String(body.sql);
        if (sql.startsWith("PRAGMA table_info(mcp_servers)")) {
          return new Response(
            JSON.stringify({
              success: true,
              result: [
                {
                  results: [
                    "id",
                    "alias",
                    "group_name",
                    "description",
                    "url",
                    "transport_type",
                    "auth_type",
                    "encrypted_auth",
                    "encrypted_oauth_config",
                    "encrypted_oauth_tokens",
                    "oauth_expires_at",
                    "tools_cache",
                    "status",
                    "created_at",
                    "updated_at",
                  ].map((name) => ({ name })),
                },
              ],
            }),
            { status: 200, headers: { "content-type": "application/json" } },
          );
        }
        return new Response(JSON.stringify({ success: true, result: [{ results: [] }] }), {
          status: 200,
          headers: { "content-type": "application/json" },
        });
      }

      if (method === "GET" && rel === "/r2/buckets/mcp-nexus-storage") {
        return new Response(JSON.stringify({ success: true, result: { name: "mcp-nexus-storage" } }), {
          status: 200,
          headers: { "content-type": "application/json" },
        });
      }

      if (method === "GET" && rel === "/pages/projects/mcp-nexus") {
        return new Response(JSON.stringify({ success: true, result: existingProjectState }), {
          status: 200,
          headers: { "content-type": "application/json" },
        });
      }

      if (method === "PATCH" && rel === "/pages/projects/mcp-nexus") {
        for (const envKey of ["production", "preview"] as const) {
          const patch = body.deployment_configs?.[envKey];
          if (!patch) continue;
          const target = existingProjectState.deployment_configs[envKey];
          if (patch.compatibility_date) {
            (target as { compatibility_date?: string }).compatibility_date = patch.compatibility_date;
          }
          if (patch.compatibility_flags) {
            target.compatibility_flags = patch.compatibility_flags;
          }
          if (patch.env_vars) {
            target.env_vars = { ...target.env_vars, ...patch.env_vars };
          }
        }
        return new Response(JSON.stringify({ success: true, result: existingProjectState }), {
          status: 200,
          headers: { "content-type": "application/json" },
        });
      }

      return new Response(JSON.stringify({ success: false }), { status: 404 });
    });

    const res = await runCloudflareAutoSetup({
      cwd: tmpProject,
      env: {
        CLOUDFLARE_API_TOKEN: "cf-token-live-002",
        CLOUDFLARE_ACCOUNT_ID: "acc-test-002",
        CF_PAGES_URL: "https://a1b2c3d4.mcp-nexus.pages.dev",
      },
      fetchImpl: paginatedFetch,
      logger: { log: () => undefined },
      retryDelayMs: 0,
    });

    expect(res.d1).toEqual({ uuid: "d1-page2-uuid", name: "mcp-nexus-db", created: false });
    expect(res.pages?.projectName).toBe("mcp-nexus");
    // Existing custom flag preserved and nodejs_compat appended
    expect(existingProjectState.deployment_configs.production.compatibility_date).toBe("2024-11-01");
    expect(existingProjectState.deployment_configs.production.compatibility_flags).toEqual([
      "streams_enable_constructors",
      "nodejs_compat",
    ]);
    // Missing compatibility_date backfilled with default while keeping flags
    expect(
      (existingProjectState.deployment_configs.preview as { compatibility_date?: string }).compatibility_date,
    ).toBe("2025-03-01");
    expect(existingProjectState.deployment_configs.preview.compatibility_flags).toEqual(["nodejs_compat"]);

    // Cross-env ENCRYPTION_KEY divergence guard: remove preview ENCRYPTION_KEY while sharing d1-page2-uuid
    delete (existingProjectState.deployment_configs.preview.env_vars as Record<string, unknown>)
      .ENCRYPTION_KEY;

    await expect(
      runCloudflareAutoSetup({
        cwd: tmpProject,
        env: {
          CLOUDFLARE_API_TOKEN: "cf-token-live-002",
          CLOUDFLARE_ACCOUNT_ID: "acc-test-002",
        },
        fetchImpl: paginatedFetch,
        logger: { log: () => undefined },
        retryDelayMs: 0,
      }),
    ).rejects.toThrow("ENCRYPTION_KEY");
  });

  it("returns 503 JSON/HTML and structured MCP isError responses when DB or STORAGE bindings are absent", async () => {
    const unboundEnv: Env = {
      DB: undefined as unknown as D1Database,
      STORAGE: undefined as unknown as R2Bucket,
      SECRET_SLUG: "unbound-pages-slug",
      ENCRYPTION_KEY: "unbound-pages-enc-key",
      ADMIN_USERNAME: "admin",
      ADMIN_PASSWORD: "UnboundAdminPassword!1",
    };

    const loginRes = await callPages(
      "https://gateway.pages.dev/api/admin/login",
      {
        method: "POST",
        headers: {
          "content-type": "application/json",
          host: "gateway.pages.dev",
          origin: "https://gateway.pages.dev",
        },
        body: JSON.stringify({ username: "admin", password: "UnboundAdminPassword!1" }),
      },
      unboundEnv,
    );
    expect(loginRes.status).toBe(200);
    const cookie = (loginRes.headers.get("set-cookie") ?? "").split(";")[0] ?? "";

    const overviewRes = await callPages(
      "https://gateway.pages.dev/api/admin/overview",
      { headers: { host: "gateway.pages.dev", cookie } },
      unboundEnv,
    );
    expect(overviewRes.status).toBe(503);
    expect(await overviewRes.json()).toMatchObject({ code: "UNBOUND_D1" });

    const r2Res = await callPages(
      "https://gateway.pages.dev/api/admin/r2?key=outputs%2Fsample.txt",
      { headers: { host: "gateway.pages.dev", cookie } },
      unboundEnv,
    );
    expect(r2Res.status).toBe(503);
    expect(await r2Res.json()).toMatchObject({ code: "UNBOUND_R2" });

    const cbRes = await callPages(
      "https://gateway.pages.dev/api/oauth/callback?state=s1&code=c1",
      { headers: { host: "gateway.pages.dev", cookie } },
      unboundEnv,
    );
    expect(cbRes.status).toBe(503);
    expect(await cbRes.text()).toContain("Database Binding Unavailable");

    const server = createMasterMcpServer(unboundEnv);
    const client = new Client({ name: "unbound-test", version: "1.0.0" });
    const [ct, st] = InMemoryTransport.createLinkedPair();
    await server.connect(st);
    await client.connect(ct);
    try {
      for (const [toolName, toolArgs] of [
        ["connect_mcp", { alias: "gh", url: "https://example.com/mcp" }],
        ["edit_mcp", { alias: "gh", group: "Work" }],
        ["list_mcps", {}],
        ["call_tool", { alias: "gh", toolName: "ping", args: {} }],
        ["disconnect_mcp", { alias: "gh" }],
      ] as const) {
        const res = await client.callTool({ name: toolName, arguments: toolArgs });
        expect(res.isError).toBe(true);
        const text = (res.content as Array<{ text?: string }>).map((c) => c.text ?? "").join("\n");
        expect(text).toContain("D1 database binding (DB)");
      }

      const readRes = await client.callTool({
        name: "read_r2_output",
        arguments: { key: "outputs/sample.txt" },
      });
      expect(readRes.isError).toBe(true);
      const readText = (readRes.content as Array<{ text?: string }>)
        .map((c) => c.text ?? "")
        .join("\n");
      expect(readText).toContain("R2 storage binding (STORAGE)");
    } finally {
      await client.close();
      await server.close();
    }
  });

  it("persists adminConfig across Node snapshot restarts and loads legacy v1 snapshots without adminConfig", async () => {
    const tmpDir = await mkdtemp(path.join(os.tmpdir(), "mcp-nexus-node-snap-"));
    tempDirs.push(tmpDir);
    const snapshotPath = path.join(tmpDir, "state.json");

    const prevDataFile = process.env.MCP_NEXUS_DATA_FILE;
    const prevEncKey = process.env.ENCRYPTION_KEY;
    const prevAdminPw = process.env.ADMIN_PASSWORD;
    const prevSlug = process.env.SECRET_SLUG;

    try {
      process.env.MCP_NEXUS_DATA_FILE = snapshotPath;
      process.env.ENCRYPTION_KEY = "node-snapshot-test-enc-key";
      process.env.SECRET_SLUG = "node-snapshot-test-slug";
      delete process.env.ADMIN_PASSWORD;

      const env1 = await buildNodeEnv();
      const { default: app } = await import("../src/index");
      const setupRes = await app.request(
        "http://localhost/api/admin/setup",
        {
          method: "POST",
          headers: {
            "content-type": "application/json",
            host: "localhost",
            origin: "http://localhost",
          },
          body: JSON.stringify({
            username: "local-owner",
            password: "LocalSnapshotPassword!1",
          }),
        },
        env1,
      );
      expect(setupRes.status).toBe(200);
      await env1.flushPersistence?.();

      const env2 = await buildNodeEnv();
      const sessRes = await app.request("http://localhost/api/admin/session", {}, env2);
      expect(await sessRes.json()).toEqual({
        authenticated: false,
        username: null,
        setupRequired: false,
        configured: true,
      });

      const loginRes = await app.request(
        "http://localhost/api/admin/login",
        {
          method: "POST",
          headers: {
            "content-type": "application/json",
            host: "localhost",
            origin: "http://localhost",
          },
          body: JSON.stringify({
            username: "local-owner",
            password: "LocalSnapshotPassword!1",
          }),
        },
        env2,
      );
      expect(loginRes.status).toBe(200);

      // Legacy v1 snapshot without adminConfig field continues to load safely
      const legacyFile = path.join(tmpDir, "legacy-v1.json");
      await writeFile(
        legacyFile,
        JSON.stringify({
          version: 1,
          nextServerId: 2,
          nextLogId: 3,
          servers: [],
          logs: [],
          r2: [],
        }),
        "utf8",
      );
      const legacyPersistence = await initPersistence(legacyFile);
      expect(legacyPersistence.initialState?.adminConfig).toBeNull();
      const legacyD1 = createInMemoryD1(legacyPersistence.initialState);
      expect(legacyD1.getAdminConfig()).toBeNull();
    } finally {
      if (prevDataFile === undefined) delete process.env.MCP_NEXUS_DATA_FILE;
      else process.env.MCP_NEXUS_DATA_FILE = prevDataFile;
      if (prevEncKey === undefined) delete process.env.ENCRYPTION_KEY;
      else process.env.ENCRYPTION_KEY = prevEncKey;
      if (prevAdminPw === undefined) delete process.env.ADMIN_PASSWORD;
      else process.env.ADMIN_PASSWORD = prevAdminPw;
      if (prevSlug === undefined) delete process.env.SECRET_SLUG;
      else process.env.SECRET_SLUG = prevSlug;
    }
  });

  it("redirects /admin/ and any-URL browser navigation to /admin while setup or Build #1 bindings are pending, preserving API stealth", async () => {
    // 1) Simulated Build #1 isolate (DB, ENCRYPTION_KEY, SECRET_SLUG, ALLOW_ADMIN_SETUP not yet attached)
    const build1Env = {
      DB: undefined,
      STORAGE: undefined,
      SECRET_SLUG: undefined,
      ENCRYPTION_KEY: undefined,
    } as unknown as Env;

    const build1Session = await callPages(
      "https://mcp-nexus.pages.dev/api/admin/session",
      undefined,
      build1Env,
    );
    expect(build1Session.status).toBe(200);
    expect(await build1Session.json()).toEqual({
      authenticated: false,
      username: null,
      setupRequired: false,
      configured: false,
      bindingsPending: true,
    });

    // Browser HTML visits to /admin/, /admin/foo, single-segment and multi-segment routes redirect to /admin
    for (const targetPath of ["/admin/", "/admin/settings", "/setup", "/random/mcp"]) {
      const res = await callPages(
        `https://mcp-nexus.pages.dev${targetPath}`,
        { headers: { accept: "text/html,application/xhtml+xml" } },
        build1Env,
      );
      expect(res.status).toBe(302);
      expect(res.headers.get("location")).toBe("/admin");
    }

    // Non-HTML callers still receive stealth 500/404 responses (zero leak of /admin)
    const apiBuild1 = await callPages(
      "https://mcp-nexus.pages.dev/wrong-slug/mcp",
      { method: "POST", headers: { "content-type": "application/json" } },
      build1Env,
    );
    expect(apiBuild1.status).toBe(500);
    expect(await apiBuild1.json()).toEqual({ error: "Server misconfigured" });

    const apiNotFoundBuild1 = await callPages(
      "https://mcp-nexus.pages.dev/api/admin/nonexistent",
      { headers: { accept: "text/html" } },
      build1Env,
    );
    expect(apiNotFoundBuild1.status).toBe(401);
    expect(apiNotFoundBuild1.headers.get("location")).toBeNull();

    // /admin shell contains pending-bindings guidance and retry button
    const adminHtmlRes = await callPages("https://mcp-nexus.pages.dev/admin", undefined, build1Env);
    expect(adminHtmlRes.status).toBe(200);
    const adminHtml = await adminHtmlRes.text();
    expect(adminHtml).toContain("Cloudflare Bindings Pending");
    expect(adminHtml).toContain('id="unconfigured-retry-btn"');

    // 2) After Retry deployment attaches DB/ENCRYPTION_KEY/ALLOW_ADMIN_SETUP=true, setupRequired=true triggers browser any-URL redirects
    const persistent = createPersistentAdminD1();
    const retryEnv = createPagesEnv({
      DB: persistent.db,
      ALLOW_ADMIN_SETUP: "true",
    });

    const retrySession = await callPages(
      "https://mcp-nexus.pages.dev/api/admin/session",
      undefined,
      retryEnv,
    );
    expect(await retrySession.json()).toEqual({
      authenticated: false,
      username: null,
      setupRequired: true,
      configured: true,
    });

    for (const targetPath of ["/admin/", "/dashboard", "/wrong-secret/sse", `/${retryEnv.SECRET_SLUG}/unknown`]) {
      const res = await callPages(
        `https://mcp-nexus.pages.dev${targetPath}`,
        { headers: { accept: "text/html" } },
        retryEnv,
      );
      expect(res.status).toBe(302);
      expect(res.headers.get("location")).toBe("/admin");
    }

    const nonHtmlWrongSecret = await callPages(
      "https://mcp-nexus.pages.dev/wrong-secret/mcp",
      { headers: { accept: "application/json" } },
      retryEnv,
    );
    expect(nonHtmlWrongSecret.status).toBe(404);

    // 3) Complete admin setup -> any-URL redirect stops (reverts to stealth 404), while /admin/ still redirects cleanly
    const setupRes = await callPages(
      "https://mcp-nexus.pages.dev/api/admin/setup",
      {
        method: "POST",
        headers: {
          "content-type": "application/json",
          host: "mcp-nexus.pages.dev",
          origin: "https://mcp-nexus.pages.dev",
        },
        body: JSON.stringify({
          username: "admin",
          password: "FirstAdminPassword!1",
        }),
      },
      retryEnv,
    );
    expect(setupRes.status).toBe(200);

    const configuredAdminSlash = await callPages(
      "https://mcp-nexus.pages.dev/admin/",
      { headers: { accept: "text/html" } },
      retryEnv,
    );
    expect(configuredAdminSlash.status).toBe(302);
    expect(configuredAdminSlash.headers.get("location")).toBe("/admin");

    for (const unknownPath of ["/dashboard", "/wrong-secret/mcp"]) {
      const stealthRes = await callPages(
        `https://mcp-nexus.pages.dev${unknownPath}`,
        { headers: { accept: "text/html" } },
        retryEnv,
      );
      expect(stealthRes.status).toBe(404);
    }

    // 4) When DB/ENCRYPTION_KEY exist but ALLOW_ADMIN_SETUP is disabled & no password, bindingsPending is omitted
    const disabledSetupEnv = createPagesEnv({
      DB: createPersistentAdminD1().db,
      SECRET_SLUG: "disabled-setup-slug-unique",
    });
    const disabledSession = await callPages(
      "https://mcp-nexus.pages.dev/api/admin/session",
      undefined,
      disabledSetupEnv,
    );
    expect(await disabledSession.json()).toEqual({
      authenticated: false,
      username: null,
      setupRequired: false,
      configured: false,
    });
  });

  it("upgrades legacy execution_logs tables missing agent_name column and creates idx_execution_logs_agent_name", async () => {
    const tmpProject = await mkdtemp(path.join(os.tmpdir(), "mcp-nexus-mah03-mig-"));
    tempDirs.push(tmpProject);
    const schemaContent = await readFile(path.resolve(process.cwd(), "schema.sql"), "utf8");
    const wranglerContent = await readFile(path.resolve(process.cwd(), "wrangler.toml"), "utf8");
    await writeFile(path.join(tmpProject, "schema.sql"), schemaContent, "utf8");
    await writeFile(path.join(tmpProject, "wrangler.toml"), wranglerContent, "utf8");

    const executedSql: string[] = [];
    const mockFetch = vi.fn<typeof fetch>().mockImplementation(async (input, init) => {
      const url = new URL(typeof input === "string" ? input : input.url);
      const rel = url.pathname.replace("/client/v4/accounts/acc-mah03", "");
      const method = (init?.method ?? "GET").toUpperCase();
      const body = init?.body ? JSON.parse(String(init.body)) : {};

      if (method === "GET" && rel === "/d1/database") {
        return new Response(
          JSON.stringify({
            success: true,
            result: [{ uuid: "d1-mah03-uuid", name: "mcp-nexus-db" }],
            result_info: { total_pages: 1 },
          }),
          { status: 200, headers: { "content-type": "application/json" } },
        );
      }

      if (method === "POST" && rel === "/d1/database/d1-mah03-uuid/query") {
        const sql = String(body.sql);
        executedSql.push(sql);
        if (sql.startsWith("PRAGMA table_info(mcp_servers)")) {
          return new Response(
            JSON.stringify({
              success: true,
              result: [
                {
                  results: [
                    "id",
                    "alias",
                    "short_id",
                    "group_name",
                    "description",
                    "ai_instruction",
                    "url",
                    "transport_type",
                    "auth_type",
                    "encrypted_auth",
                    "encrypted_oauth_config",
                    "encrypted_oauth_tokens",
                    "oauth_expires_at",
                    "tools_cache",
                    "status",
                  ].map((name) => ({ name })),
                },
              ],
            }),
            { status: 200, headers: { "content-type": "application/json" } },
          );
        }
        if (sql.startsWith("PRAGMA table_info(execution_logs)")) {
          return new Response(
            JSON.stringify({
              success: true,
              result: [
                {
                  results: [
                    "id",
                    "alias",
                    "tool_name",
                    "status",
                    "duration_ms",
                    "r2_output_key",
                    "error_message",
                    "created_at",
                  ].map((name) => ({ name })),
                },
              ],
            }),
            { status: 200, headers: { "content-type": "application/json" } },
          );
        }
        return new Response(JSON.stringify({ success: true, result: [{ results: [] }] }), {
          status: 200,
          headers: { "content-type": "application/json" },
        });
      }

      if (method === "GET" && rel.startsWith("/r2/buckets/")) {
        return new Response(JSON.stringify({ success: true, result: { name: "mcp-nexus-storage" } }), {
          status: 200,
          headers: { "content-type": "application/json" },
        });
      }

      if (method === "GET" && rel === "/pages/projects/mcp-nexus") {
        return new Response(
          JSON.stringify({
            success: true,
            result: {
              name: "mcp-nexus",
              deployment_configs: {
                production: {
                  compatibility_date: "2025-03-01",
                  compatibility_flags: ["nodejs_compat"],
                  d1_databases: { DB: { id: "d1-mah03-uuid" } },
                  r2_buckets: { STORAGE: { name: "mcp-nexus-storage" } },
                  env_vars: {
                    SECRET_SLUG: { type: "secret_text", value: "" },
                    ENCRYPTION_KEY: { type: "secret_text", value: "" },
                    ALLOW_ADMIN_SETUP: { type: "plain_text", value: "true" },
                  },
                },
                preview: {
                  compatibility_date: "2025-03-01",
                  compatibility_flags: ["nodejs_compat"],
                  d1_databases: { DB: { id: "d1-mah03-uuid" } },
                  r2_buckets: { STORAGE: { name: "mcp-nexus-storage" } },
                  env_vars: {
                    SECRET_SLUG: { type: "secret_text", value: "" },
                    ENCRYPTION_KEY: { type: "secret_text", value: "" },
                    ALLOW_ADMIN_SETUP: { type: "plain_text", value: "true" },
                  },
                },
              },
            },
          }),
          { status: 200, headers: { "content-type": "application/json" } },
        );
      }

      return new Response(JSON.stringify({ success: false }), { status: 404 });
    });

    const result = await runCloudflareAutoSetup({
      cwd: tmpProject,
      env: {
        CLOUDFLARE_API_TOKEN: "cf-tok-mah03",
        CLOUDFLARE_ACCOUNT_ID: "acc-mah03",
      },
      fetchImpl: mockFetch,
      logger: { log: () => undefined },
      retryDelayMs: 0,
    });

    expect(result.schemaResult?.upgradedColumns).toBe(1);
    expect(executedSql).toContain(
      "ALTER TABLE execution_logs ADD COLUMN agent_name TEXT NOT NULL DEFAULT '';",
    );
    expect(executedSql).toContain(
      "CREATE INDEX IF NOT EXISTS idx_execution_logs_agent_name ON execution_logs (agent_name);",
    );
  });
});

