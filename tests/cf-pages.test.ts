import { mkdtemp, readFile, rm, stat, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { onRequest } from "../functions/[[path]]";
import { runCloudflareAutoSetup, splitSqlStatements } from "../scripts/cf-auto-setup.mjs";
import { buildPagesOutput } from "../scripts/cf-build-pages.mjs";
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
    expect(parsedStatements).toHaveLength(8);
    expect(parsedStatements.some((s) => s.includes("CREATE TABLE IF NOT EXISTS admin_config"))).toBe(true);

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
            d1_databases: Record<string, { id: string }>;
            r2_buckets: Record<string, { name: string }>;
            env_vars: Record<string, { type: string; value: string }>;
          };
          preview: {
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

    expect(run3Upgrade.schemaResult?.upgradedColumns).toBe(6);
    expect(
      cfState.executedSql.filter((q) => q.startsWith("ALTER TABLE mcp_servers ADD COLUMN")),
    ).toHaveLength(6);
    expect(cfState.executedSql).toContain(
      "CREATE INDEX IF NOT EXISTS idx_mcp_servers_group ON mcp_servers (group_name);",
    );
  });
});
