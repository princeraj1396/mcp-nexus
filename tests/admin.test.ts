import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type {
  AuthType,
  Env,
  ExecutionLogRecord,
  McpServerRecord,
  OAuthStateRecord,
} from "../src/types";

vi.mock("../src/proxy/client", async () => {
  const actual = await vi.importActual<typeof import("../src/proxy/client")>(
    "../src/proxy/client",
  );
  return {
    ...actual,
    discoverRemoteMcp: vi.fn(),
    discoverRemoteMcpForRecord: vi.fn(),
  };
});

import app from "../src/index";
import { discoverRemoteMcp, discoverRemoteMcpForRecord } from "../src/proxy/client";

function formatSqlTimestamp(date: Date = new Date()): string {
  return date.toISOString().replace("T", " ").slice(0, 19);
}

function createAdminTestEnv(overrides?: Partial<Env>) {
  const servers = new Map<string, McpServerRecord>();
  const logs: ExecutionLogRecord[] = [];
  const oauthStates = new Map<string, OAuthStateRecord>();
  const r2Store = new Map<string, string>();
  let nextServerId = 1;
  let nextLogId = 1;

  const db = {
    prepare(sql: string) {
      let bound: unknown[] = [];
      const stmt = {
        bind(...values: unknown[]) {
          bound = values;
          return stmt;
        },
        async run() {
          if (sql.includes("INSERT INTO mcp_servers")) {
            const now = formatSqlTimestamp();
            const [
              alias,
              groupName,
              description,
              url,
              transportType,
              authType,
              encryptedAuth,
              encryptedOAuthConfig,
              encryptedOAuthTokens,
              oauthExpiresAt,
              toolsCache,
            ] = bound as [
              string,
              string,
              string,
              string,
              McpServerRecord["transport_type"],
              AuthType,
              string | null,
              string | null,
              string | null,
              string | null,
              string,
            ];
            const existing = servers.get(alias);
            servers.set(alias, {
              id: existing?.id ?? nextServerId++,
              alias,
              group_name: groupName,
              description,
              url,
              transport_type: transportType,
              auth_type: authType,
              encrypted_auth: encryptedAuth,
              encrypted_oauth_config: encryptedOAuthConfig,
              encrypted_oauth_tokens: encryptedOAuthTokens,
              oauth_expires_at: oauthExpiresAt,
              tools_cache: toolsCache,
              status: "active",
              created_at: existing?.created_at ?? now,
              updated_at: now,
            });
            return { success: true, meta: { changes: 1 } };
          }

          if (sql.includes("UPDATE mcp_servers")) {
            if (sql.includes("SET encrypted_oauth_tokens = ?")) {
              const [tokens, expiresAt, alias] = bound as [
                string | null,
                string | null,
                string,
              ];
              const existing = servers.get(alias);
              if (!existing) return { success: true, meta: { changes: 0 } };
              existing.encrypted_oauth_tokens = tokens;
              existing.oauth_expires_at = expiresAt;
              return { success: true, meta: { changes: 1 } };
            }

            const targetAlias = bound[bound.length - 1] as string;
            const existing = servers.get(targetAlias);
            if (!existing) return { success: true, meta: { changes: 0 } };

            const setClause = sql.slice(
              sql.indexOf("SET ") + 4,
              sql.indexOf(" WHERE "),
            );
            const parts = setClause.split(",").map((p) => p.trim());
            let bindIdx = 0;
            const updated: McpServerRecord = { ...existing };

            for (const part of parts) {
              if (part.startsWith("updated_at")) {
                updated.updated_at = formatSqlTimestamp();
                continue;
              }
              const col = part.split("=")[0]?.trim();
              const val = bound[bindIdx++];
              switch (col) {
                case "alias":
                  updated.alias = String(val);
                  break;
                case "group_name":
                  updated.group_name = String(val);
                  break;
                case "description":
                  updated.description = String(val);
                  break;
                case "url":
                  updated.url = String(val);
                  break;
                case "transport_type":
                  updated.transport_type = val as McpServerRecord["transport_type"];
                  break;
                case "auth_type":
                  updated.auth_type = val as AuthType;
                  break;
                case "encrypted_auth":
                  updated.encrypted_auth = val as string | null;
                  break;
                case "encrypted_oauth_config":
                  updated.encrypted_oauth_config = val as string | null;
                  break;
                case "encrypted_oauth_tokens":
                  updated.encrypted_oauth_tokens = val as string | null;
                  break;
                case "oauth_expires_at":
                  updated.oauth_expires_at = val as string | null;
                  break;
                case "tools_cache":
                  updated.tools_cache = String(val);
                  break;
              }
            }

            if (updated.alias !== targetAlias) {
              if (servers.has(updated.alias)) {
                throw new Error("UNIQUE constraint failed");
              }
              servers.delete(targetAlias);
            }
            servers.set(updated.alias, updated);
            return { success: true, meta: { changes: 1 } };
          }

          if (sql.includes("DELETE FROM mcp_servers")) {
            const [alias] = bound as [string];
            const deleted = servers.delete(alias);
            return { success: true, meta: { changes: deleted ? 1 : 0 } };
          }

          if (sql.includes("INSERT INTO oauth_states")) {
            const [state, alias, code_verifier, redirect_uri, expires_at] = bound as [
              string,
              string,
              string,
              string,
              string,
            ];
            oauthStates.set(state, {
              state,
              alias,
              code_verifier,
              redirect_uri,
              expires_at,
              created_at: formatSqlTimestamp(),
            });
            return { success: true, meta: { changes: 1 } };
          }

          if (sql.includes("DELETE FROM oauth_states")) {
            const [state, nowIso] = bound as [string, string];
            let changes = oauthStates.delete(state) ? 1 : 0;
            for (const [k, v] of oauthStates.entries()) {
              if (v.expires_at <= nowIso) {
                oauthStates.delete(k);
                changes++;
              }
            }
            return { success: true, meta: { changes } };
          }

          return { success: true, meta: { changes: 0 } };
        },
        async first() {
          if (sql.includes("FROM mcp_servers")) {
            return servers.get(String(bound[0])) ?? null;
          }
          if (sql.includes("FROM oauth_states")) {
            return oauthStates.get(String(bound[0])) ?? null;
          }
          return null;
        },
        async all() {
          if (sql.includes("GROUP BY group_name")) {
            const counts = new Map<string, number>();
            for (const row of servers.values()) {
              const name = row.group_name ?? "General";
              counts.set(name, (counts.get(name) ?? 0) + 1);
            }
            return {
              results: Array.from(counts.entries())
                .sort(([a], [b]) => a.localeCompare(b))
                .map(([name, count]) => ({ name, count })),
            };
          }
          if (sql.includes("FROM mcp_servers")) {
            const filterGroup = sql.includes("AND group_name = ?")
              ? String(bound[0])
              : undefined;
            return {
              results: Array.from(servers.values())
                .filter((row) => !filterGroup || row.group_name === filterGroup)
                .sort((a, b) => a.alias.localeCompare(b.alias))
                .map((row) => ({
                  id: row.id,
                  alias: row.alias,
                  group_name: row.group_name ?? "General",
                  description: row.description ?? "",
                  url: row.url,
                  transport_type: row.transport_type,
                  auth_type: row.auth_type ?? "none",
                  has_auth: row.encrypted_auth || row.encrypted_oauth_tokens ? 1 : 0,
                  has_oauth_tokens: row.encrypted_oauth_tokens ? 1 : 0,
                  oauth_expires_at: row.oauth_expires_at ?? null,
                  tools_cache: row.tools_cache,
                  status: row.status,
                  created_at: row.created_at,
                  updated_at: row.updated_at,
                })),
            };
          }
          if (sql.includes("FROM execution_logs")) {
            const hasAlias = sql.includes("alias = ?");
            const hasAgent = sql.includes("agent_name = ?");
            let idx = 0;
            const aliasFilter = hasAlias ? String(bound[idx++]) : undefined;
            const agentFilter = hasAgent ? String(bound[idx++]) : undefined;
            const limit = Number(bound[idx] ?? 50);
            return {
              results: logs
                .filter(
                  (l) =>
                    (!aliasFilter || l.alias === aliasFilter) &&
                    (!agentFilter || (l.agent_name ?? "") === agentFilter),
                )
                .slice()
                .reverse()
                .slice(0, limit),
            };
          }
          return { results: [] };
        },
      };
      return stmt;
    },
  } as unknown as D1Database;

  const storage = {
    async put(key: string, value: string) {
      r2Store.set(key, value);
    },
    async get(key: string) {
      const val = r2Store.get(key);
      if (val === undefined) return null;
      return {
        size: val.length,
        body: { cancel: async () => undefined },
        text: async () => val,
      };
    },
  } as unknown as R2Bucket;

  const env: Env = {
    DB: db,
    STORAGE: storage,
    SECRET_SLUG: "super-secret-gateway-slug",
    ENCRYPTION_KEY: "test-encryption-key-for-admin-tests",
    ADMIN_USERNAME: "admin",
    ADMIN_PASSWORD: "StrongPassword!123",
    ...overrides,
  };

  return {
    env,
    servers,
    r2Store,
    addLog: (entry: Omit<ExecutionLogRecord, "id" | "created_at">) => {
      logs.push({
        id: nextLogId++,
        created_at: formatSqlTimestamp(),
        ...entry,
      });
    },
  };
}

function extractCookie(setCookie: string | null): string {
  if (!setCookie) return "";
  return setCookie.split(";")[0] ?? "";
}

async function loginAsAdmin(env: Env): Promise<string> {
  const res = await app.request(
    "http://localhost/api/admin/login",
    {
      method: "POST",
      headers: {
        "content-type": "application/json",
        host: "localhost",
        origin: "http://localhost",
      },
      body: JSON.stringify({
        username: env.ADMIN_USERNAME ?? "admin",
        password: env.ADMIN_PASSWORD,
      }),
    },
    env,
  );
  expect(res.status).toBe(200);
  return extractCookie(res.headers.get("set-cookie"));
}

describe("Admin Auth, Control API, OAuth Callback & Web UI", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("renders CSP-locked /admin shell without leaking secrets and redirects HTML root /", async () => {
    const { env } = createAdminTestEnv();

    const uiRes = await app.request("http://localhost/admin", {}, env);
    expect(uiRes.status).toBe(200);
    expect(uiRes.headers.get("content-security-policy")).toContain("default-src 'self'");
    const html = await uiRes.text();
    expect(html).toContain("mcp-nexus");
    expect(html).not.toContain(env.SECRET_SLUG);
    expect(html).not.toContain(env.ENCRYPTION_KEY);
    expect(html).not.toContain(env.ADMIN_PASSWORD ?? "");

    const browserRoot = await app.request(
      "http://localhost/",
      { headers: { accept: "text/html,application/xhtml+xml" } },
      env,
    );
    expect(browserRoot.status).toBe(302);
    expect(browserRoot.headers.get("location")).toBe("/admin");

    const apiRoot = await app.request(
      "http://localhost/",
      { headers: { accept: "application/json" } },
      env,
    );
    expect(apiRoot.status).toBe(404);
  });

  it("enforces admin setup, login, CSRF origin check, rate limiting, and session logout", async () => {
    const setupEnv = createAdminTestEnv({
      SECRET_SLUG: "bootstrap-unique-slug-1",
      ADMIN_PASSWORD: undefined,
      ALLOW_ADMIN_SETUP: "true",
    }).env;

    const initial = await app.request("http://localhost/api/admin/session", {}, setupEnv);
    expect(await initial.json()).toEqual({
      authenticated: false,
      username: null,
      setupRequired: true,
      configured: true,
    });

    // Cross-origin mutation rejected with 403
    const csrfBlocked = await app.request(
      "http://localhost/api/admin/setup",
      {
        method: "POST",
        headers: {
          "content-type": "application/json",
          host: "localhost",
          origin: "https://attacker.example",
        },
        body: JSON.stringify({ password: "NewPassword123!" }),
      },
      setupEnv,
    );
    expect(csrfBlocked.status).toBe(403);

    // First-run setup claims account & issues HttpOnly cookie
    const setupRes = await app.request(
      "http://localhost/api/admin/setup",
      {
        method: "POST",
        headers: {
          "content-type": "application/json",
          host: "localhost",
          origin: "http://localhost",
        },
        body: JSON.stringify({ username: "owner", password: "NewPassword123!" }),
      },
      setupEnv,
    );
    expect(setupRes.status).toBe(200);
    const cookie = extractCookie(setupRes.headers.get("set-cookie"));
    expect(cookie).toContain("mcp_nexus_admin=");

    // Second setup attempt blocked with 409
    const secondSetup = await app.request(
      "http://localhost/api/admin/setup",
      {
        method: "POST",
        headers: { "content-type": "application/json", host: "localhost", origin: "http://localhost" },
        body: JSON.stringify({ password: "AnotherPassword123!" }),
      },
      setupEnv,
    );
    expect(secondSetup.status).toBe(409);

    // Logout clears cookie
    const logoutRes = await app.request(
      "http://localhost/api/admin/logout",
      {
        method: "POST",
        headers: { host: "localhost", origin: "http://localhost", cookie },
      },
      setupEnv,
    );
    expect(logoutRes.status).toBe(200);
    expect(logoutRes.headers.get("set-cookie")).toContain("Max-Age=0");

    // Rate limiting triggers 429 after 10 failures from same IP
    const rlEnv = createAdminTestEnv().env;
    for (let i = 0; i < 10; i++) {
      const fail = await app.request(
        "http://localhost/api/admin/login",
        {
          method: "POST",
          headers: {
            "content-type": "application/json",
            host: "localhost",
            origin: "http://localhost",
            "cf-connecting-ip": "203.0.113.55",
          },
          body: JSON.stringify({ username: "admin", password: "wrong" }),
        },
        rlEnv,
      );
      expect(fail.status).toBe(401);
    }

    const throttled = await app.request(
      "http://localhost/api/admin/login",
      {
        method: "POST",
        headers: {
          "content-type": "application/json",
          host: "localhost",
          origin: "http://localhost",
          "cf-connecting-ip": "203.0.113.55",
        },
        body: JSON.stringify({ username: "admin", password: "wrong" }),
      },
      rlEnv,
    );
    expect(throttled.status).toBe(429);
    expect(throttled.headers.get("retry-after")).toBeTruthy();
  });

  it("supports authenticated CRUD, filtering, SSRF rejection, logs, R2 chunks, and OAuth PKCE callback", async () => {
    const { env, servers, r2Store, addLog } = createAdminTestEnv();

    // Unauthenticated /api/admin/* and /api/oauth/callback rejected with 401
    expect((await app.request("http://localhost/api/admin/overview", {}, env)).status).toBe(401);
    expect((await app.request("http://localhost/api/oauth/callback?state=abc&code=123", {}, env)).status).toBe(401);

    const cookie = await loginAsAdmin(env);

    vi.mocked(discoverRemoteMcp).mockResolvedValue({
      resolvedTransport: "streamable-http",
      tools: [{ name: "search", description: "Search docs", inputSchema: { type: "object" } }],
    });
    vi.mocked(discoverRemoteMcpForRecord).mockResolvedValue({
      resolvedTransport: "streamable-http",
      tools: [
        { name: "search", description: "Search docs", inputSchema: { type: "object" } },
        { name: "create_page", description: "Create page", inputSchema: { type: "object" } },
      ],
    });

    // Reject SSRF target URL
    const ssrfRes = await app.request(
      "http://localhost/api/admin/servers",
      {
        method: "POST",
        headers: { "content-type": "application/json", host: "localhost", origin: "http://localhost", cookie },
        body: JSON.stringify({
          alias: "localbad",
          url: "http://127.0.0.1:9000/mcp",
          authType: "none",
          testConnection: false,
        }),
      },
      env,
    );
    expect(ssrfRes.status).toBe(400);

    // Create Bearer server in DevTools
    const bearerRes = await app.request(
      "http://localhost/api/admin/servers",
      {
        method: "POST",
        headers: { "content-type": "application/json", host: "localhost", origin: "http://localhost", cookie },
        body: JSON.stringify({
          alias: "github",
          group: "DevTools",
          description: "GitHub tools",
          url: "https://mcp.github.example/mcp",
          authType: "bearer",
          authHeader: "Bearer ghp_secret_value",
          testConnection: true,
        }),
      },
      env,
    );
    expect(bearerRes.status).toBe(201);
    const bearerJson = (await bearerRes.json()) as { server: { has_auth: boolean; tools: unknown[] } };
    expect(bearerJson.server.has_auth).toBe(true);
    expect(bearerJson.server.tools).toHaveLength(1);
    expect(JSON.stringify(bearerJson)).not.toContain("ghp_secret_value");

    // Create OAuth 2.0 PKCE server in Work
    const oauthCreate = await app.request(
      "http://localhost/api/admin/servers",
      {
        method: "POST",
        headers: { "content-type": "application/json", host: "localhost", origin: "http://localhost", cookie },
        body: JSON.stringify({
          alias: "notion",
          group: "Work",
          url: "https://mcp.notion.example/mcp",
          authType: "oauth2",
          oauthConfig: {
            grantType: "authorization_code",
            authorizationUrl: "https://oauth.notion.example/authorize",
            tokenUrl: "https://oauth.notion.example/token",
            clientId: "notion-cid",
            clientSecret: "notion-csec",
            scopes: "read",
          },
          testConnection: false,
        }),
      },
      env,
    );
    expect(oauthCreate.status).toBe(201);

    // Start OAuth flow -> returns authorizeUrl with PKCE
    const startOAuth = await app.request(
      "http://localhost/api/admin/servers/notion/oauth/start",
      {
        method: "POST",
        headers: { host: "localhost", origin: "http://localhost", cookie },
      },
      env,
    );
    expect(startOAuth.status).toBe(200);
    const { authorizeUrl } = (await startOAuth.json()) as { authorizeUrl: string };
    const authParsed = new URL(authorizeUrl);
    const state = authParsed.searchParams.get("state") ?? "";
    expect(authParsed.searchParams.get("code_challenge_method")).toBe("S256");

    // Mock OAuth token endpoint for callback
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            access_token: "oauth_access_tok_live",
            refresh_token: "oauth_refresh_tok_live",
            token_type: "Bearer",
            expires_in: 3600,
          }),
          { status: 200, headers: { "content-type": "application/json" } },
        ),
      ),
    );

    const cbRes = await app.request(
      `http://localhost/api/oauth/callback?state=${encodeURIComponent(state)}&code=auth_code_999`,
      { headers: { host: "localhost", cookie } },
      env,
    );
    expect(cbRes.status).toBe(200);
    const cbHtml = await cbRes.text();
    expect(cbHtml).toContain('data-ok="1"');
    expect(cbHtml).toContain('data-alias="notion"');
    expect(servers.get("notion")?.encrypted_oauth_tokens).toBeTruthy();

    // Replaying consumed OAuth state fails cleanly with 400
    const replayCb = await app.request(
      `http://localhost/api/oauth/callback?state=${encodeURIComponent(state)}&code=auth_code_999`,
      { headers: { host: "localhost", cookie } },
      env,
    );
    expect(replayCb.status).toBe(400);

    // Filter servers by group & authType & search query
    const workList = await app.request(
      "http://localhost/api/admin/servers?group=Work&authType=oauth2&q=notion",
      { headers: { host: "localhost", cookie } },
      env,
    );
    const workJson = (await workList.json()) as { servers: Array<{ alias: string; oauth_status: string }> };
    expect(workJson.servers).toHaveLength(1);
    expect(workJson.servers[0].oauth_status).toBe("connected");

    // Test server connection endpoint syncs updated tools
    const testRes = await app.request(
      "http://localhost/api/admin/servers/notion/test",
      { method: "POST", headers: { host: "localhost", origin: "http://localhost", cookie } },
      env,
    );
    expect(testRes.status).toBe(200);
    expect(((await testRes.json()) as { toolCount: number }).toolCount).toBe(2);

    // Rename & update group via PATCH
    const patchRes = await app.request(
      "http://localhost/api/admin/servers/github",
      {
        method: "PATCH",
        headers: { "content-type": "application/json", host: "localhost", origin: "http://localhost", cookie },
        body: JSON.stringify({ newAlias: "gh-work", group: "Work" }),
      },
      env,
    );
    expect(patchRes.status).toBe(200);
    expect(servers.has("gh-work")).toBe(true);
    expect(servers.has("github")).toBe(false);

    // Logs & R2 output inspection endpoints
    r2Store.set("outputs/sample-log.txt", "hello-r2-payload");
    addLog({
      alias: "notion",
      tool_name: "search",
      status: "success",
      duration_ms: 42,
      r2_output_key: "outputs/sample-log.txt",
      error_message: null,
      agent_name: "cursor",
    });
    addLog({
      alias: "notion",
      tool_name: "create_page",
      status: "success",
      duration_ms: 55,
      r2_output_key: null,
      error_message: null,
      agent_name: "claude",
    });

    const logsRes = await app.request(
      "http://localhost/api/admin/logs?alias=notion",
      { headers: { host: "localhost", cookie } },
      env,
    );
    expect(((await logsRes.json()) as { logs: unknown[] }).logs).toHaveLength(2);

    const agentLogsRes = await app.request(
      "http://localhost/api/admin/logs?agent=cursor",
      { headers: { host: "localhost", cookie } },
      env,
    );
    const agentLogsJson = (await agentLogsRes.json()) as {
      logs: Array<{ tool_name: string; agent_name?: string }>;
    };
    expect(agentLogsJson.logs).toHaveLength(1);
    expect(agentLogsJson.logs[0].agent_name).toBe("cursor");
    expect(agentLogsJson.logs[0].tool_name).toBe("search");

    const r2Res = await app.request(
      "http://localhost/api/admin/r2?key=outputs%2Fsample-log.txt&offset=0&limit=5",
      { headers: { host: "localhost", cookie } },
      env,
    );
    expect(((await r2Res.json()) as { chunk: { content: string } }).chunk.content).toBe(
      "hello",
    );

    // Delete server
    const delRes = await app.request(
      "http://localhost/api/admin/servers/gh-work",
      { method: "DELETE", headers: { host: "localhost", origin: "http://localhost", cookie } },
      env,
    );
    expect(delRes.status).toBe(200);
    expect(servers.has("gh-work")).toBe(false);
  });
});
