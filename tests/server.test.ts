import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { AuthType, Env, McpServerRecord } from "../src/types";
import { encryptSecret } from "../src/utils/crypto";

vi.mock("../src/proxy/client", () => ({
  discoverRemoteMcp: vi.fn(),
  executeRemoteTool: vi.fn(),
}));

import { discoverRemoteMcp, executeRemoteTool } from "../src/proxy/client";
import { createMasterMcpServer } from "../src/server";
import { LARGE_OUTPUT_THRESHOLD } from "../src/storage/r2";
import type { McpAgentContext } from "../src/types";

function createInMemoryEnv() {
  const servers = new Map<string, McpServerRecord>();
  const logs: Array<Record<string, unknown>> = [];
  const r2Store = new Map<string, { value: string; metadata?: Record<string, string> }>();
  let nextId = 1;

  const db = {
    prepare(sql: string) {
      let bound: unknown[] = [];
      const stmt = {
        bind(...args: unknown[]) {
          bound = args;
          return stmt;
        },
        async run() {
          if (sql.includes("INSERT INTO mcp_servers")) {
            const existingAlias = String(bound[0]);
            const existing = servers.get(existingAlias);
            if (bound.length <= 5) {
              const [alias, url, transport_type, encrypted_auth, tools_cache] =
                bound as [string, string, McpServerRecord["transport_type"], string | null, string];
              servers.set(alias, {
                id: existing?.id ?? nextId++,
                alias,
                group_name: existing?.group_name ?? "General",
                description: existing?.description ?? "",
                url,
                transport_type,
                auth_type: existing?.auth_type ?? (encrypted_auth ? "bearer" : "none"),
                encrypted_auth,
                encrypted_oauth_config: existing?.encrypted_oauth_config ?? null,
                encrypted_oauth_tokens: existing?.encrypted_oauth_tokens ?? null,
                oauth_expires_at: existing?.oauth_expires_at ?? null,
                tools_cache,
                status: "active",
                created_at: existing?.created_at ?? "2026-12-17 00:00:00",
                updated_at: "2026-12-17 00:00:01",
              });
            } else {
              const [
                alias,
                group_name,
                description,
                url,
                transport_type,
                auth_type,
                encrypted_auth,
                encrypted_oauth_config,
                encrypted_oauth_tokens,
                oauth_expires_at,
                tools_cache,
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
              servers.set(alias, {
                id: existing?.id ?? nextId++,
                alias,
                group_name,
                description,
                url,
                transport_type,
                auth_type,
                encrypted_auth,
                encrypted_oauth_config,
                encrypted_oauth_tokens,
                oauth_expires_at,
                tools_cache,
                status: "active",
                created_at: existing?.created_at ?? "2026-12-17 00:00:00",
                updated_at: "2026-12-17 00:00:01",
              });
            }
            return { success: true, meta: { changes: 1 } };
          }
          if (sql.includes("UPDATE mcp_servers")) {
            const targetAlias = String(bound[bound.length - 1]);
            const existing = servers.get(targetAlias);
            if (!existing) return { success: true, meta: { changes: 0 } };
            const setClause = sql.slice(sql.indexOf("SET ") + 4, sql.indexOf(" WHERE "));
            const parts = setClause.split(",").map((p) => p.trim());
            let bindIdx = 0;
            const updated: McpServerRecord = { ...existing };
            for (const part of parts) {
              if (part.startsWith("updated_at")) continue;
              const col = part.split("=")[0]?.trim();
              const val = bound[bindIdx++];
              if (col === "alias") updated.alias = String(val);
              if (col === "group_name") updated.group_name = String(val);
              if (col === "description") updated.description = String(val);
              if (col === "url") updated.url = String(val);
              if (col === "transport_type") updated.transport_type = val as McpServerRecord["transport_type"];
              if (col === "auth_type") updated.auth_type = val as AuthType;
              if (col === "encrypted_auth") updated.encrypted_auth = val as string | null;
              if (col === "encrypted_oauth_config") updated.encrypted_oauth_config = val as string | null;
              if (col === "encrypted_oauth_tokens") updated.encrypted_oauth_tokens = val as string | null;
              if (col === "oauth_expires_at") updated.oauth_expires_at = val as string | null;
              if (col === "tools_cache") updated.tools_cache = String(val);
            }
            if (updated.alias !== targetAlias) {
              servers.delete(targetAlias);
            }
            servers.set(updated.alias, updated);
            return { success: true, meta: { changes: 1 } };
          }
          if (sql.includes("DELETE FROM mcp_servers")) {
            const [alias] = bound as [string];
            const existed = servers.delete(alias);
            return { success: true, meta: { changes: existed ? 1 : 0 } };
          }
          if (sql.includes("INSERT INTO execution_logs")) {
            const [alias, tool_name, status, duration_ms, r2_output_key, error_message, agent_name] =
              bound;
            logs.push({
              alias,
              tool_name,
              status,
              duration_ms,
              r2_output_key,
              error_message,
              agent_name: typeof agent_name === "string" ? agent_name : "",
            });
            return { success: true, meta: { changes: 1 } };
          }
          return { success: true, meta: { changes: 0 } };
        },
        async first() {
          if (sql.includes("SELECT * FROM mcp_servers")) {
            const [alias] = bound as [string];
            return servers.get(alias) ?? null;
          }
          return null;
        },
        async all() {
          if (sql.includes("FROM mcp_servers")) {
            const filterGroup = sql.includes("AND group_name = ?")
              ? String(bound[0])
              : undefined;
            const results = Array.from(servers.values())
              .filter((row) => !filterGroup || (row.group_name ?? "General") === filterGroup)
              .sort((a, b) => a.alias.localeCompare(b.alias))
              .map((row) => ({
                id: row.id,
                alias: row.alias,
                group_name: row.group_name ?? "General",
                description: row.description ?? "",
                url: row.url,
                transport_type: row.transport_type,
                auth_type: row.auth_type ?? (row.encrypted_auth ? "bearer" : "none"),
                has_auth: row.encrypted_auth || row.encrypted_oauth_tokens ? 1 : 0,
                has_oauth_tokens: row.encrypted_oauth_tokens ? 1 : 0,
                oauth_expires_at: row.oauth_expires_at ?? null,
                tools_cache: row.tools_cache,
                status: row.status,
                created_at: row.created_at,
                updated_at: row.updated_at,
              }));
            return { results };
          }
          return { results: [] };
        },
      };
      return stmt;
    },
  } as unknown as D1Database;

  const storage = {
    async put(
      key: string,
      value: string,
      options?: { customMetadata?: Record<string, string> },
    ) {
      r2Store.set(key, { value, metadata: options?.customMetadata });
    },
    async get(key: string) {
      const entry = r2Store.get(key);
      if (!entry) return null;
      return {
        size: entry.value.length,
        text: async () => entry.value,
        body: { cancel: vi.fn().mockResolvedValue(undefined) },
      };
    },
  } as unknown as R2Bucket;

  const env: Env = {
    DB: db,
    STORAGE: storage,
    SECRET_SLUG: "ultra-secret-slug-999",
    ENCRYPTION_KEY: "master-encryption-key-abc",
  };

  return { env, servers, logs, r2Store };
}

async function connectTestClient(env: Env, context?: McpAgentContext) {
  const server = createMasterMcpServer(env, context);
  const client = new Client({ name: "test-client", version: "1.0.0" });
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  await server.connect(serverTransport);
  await client.connect(clientTransport);
  return {
    client,
    close: async () => {
      await client.close();
      await server.close();
    },
  };
}

function getText(result: Awaited<ReturnType<Client["callTool"]>>): string {
  const content = result.content as Array<{ type: string; text?: string }>;
  return content.map((c) => c.text ?? "").join("\n");
}

describe("Master MCP Server meta-tools", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("connect_mcp encrypts auth, preserves it on reconnect, clears it when clearAuth=true, and redacts errors", async () => {
    const { env, servers } = createInMemoryEnv();
    const { client, close } = await connectTestClient(env);

    vi.mocked(discoverRemoteMcp).mockResolvedValue({
      resolvedTransport: "streamable-http",
      tools: [
        {
          name: "list_repos",
          description: "List repos",
          inputSchema: { type: "object", properties: { org: { type: "string" } } },
        },
      ],
    });

    try {
      const first = await client.callTool({
        name: "connect_mcp",
        arguments: {
          alias: "github",
          url: "https://mcp.github.example/mcp",
          authHeader: "Bearer ghp_supersecret123",
        },
      });
      expect(first.isError).toBeFalsy();
      expect(getText(first)).toContain("yes (encrypted at rest)");
      expect(getText(first)).not.toContain("ghp_supersecret123");

      const savedEncrypted = servers.get("github")?.encrypted_auth;
      expect(savedEncrypted).toBeTruthy();
      expect(savedEncrypted).not.toContain("ghp_supersecret123");

      // Reconnect without authHeader -> preserves credential
      const reconnect = await client.callTool({
        name: "connect_mcp",
        arguments: {
          alias: "github",
          url: "https://mcp.github.example/mcp",
        },
      });
      expect(getText(reconnect)).toContain(
        "yes (preserved existing encrypted credential)",
      );
      expect(vi.mocked(discoverRemoteMcp)).toHaveBeenLastCalledWith(
        "https://mcp.github.example/mcp",
        "Bearer ghp_supersecret123",
        "auto",
      );
      expect(servers.get("github")?.encrypted_auth).toBe(savedEncrypted);

      // Reconnect with clearAuth=true -> clears credential
      const cleared = await client.callTool({
        name: "connect_mcp",
        arguments: {
          alias: "github",
          url: "https://mcp.github.example/mcp",
          clearAuth: true,
        },
      });
      expect(getText(cleared)).toContain("Auth Configured: no");
      expect(servers.get("github")?.encrypted_auth).toBeNull();

      // Remote failure echoing token -> redacted
      vi.mocked(discoverRemoteMcp).mockRejectedValueOnce(
        new Error("Upstream rejected Bearer ghp_leaked999 on ultra-secret-slug-999"),
      );
      const failed = await client.callTool({
        name: "connect_mcp",
        arguments: {
          alias: "bad",
          url: "https://mcp.bad.example/mcp",
          authHeader: "Bearer ghp_leaked999",
        },
      });
      expect(failed.isError).toBe(true);
      const errText = getText(failed);
      expect(errText).not.toContain("ghp_leaked999");
      expect(errText).not.toContain("ultra-secret-slug-999");
      expect(errText).toContain("[REDACTED]");
    } finally {
      await close();
    }
  });

  it("list_mcps supports full, compact (includeSchemas=false), single-alias, and unknown-alias error", async () => {
    const { env } = createInMemoryEnv();
    const { client, close } = await connectTestClient(env);

    vi.mocked(discoverRemoteMcp).mockResolvedValue({
      resolvedTransport: "streamable-http",
      tools: [
        {
          name: "search",
          description: "Search items",
          inputSchema: { type: "object", properties: { q: { type: "string" } } },
        },
      ],
    });

    try {
      const emptyRes = await client.callTool({ name: "list_mcps", arguments: {} });
      expect(emptyRes.isError).toBeFalsy();
      expect(getText(emptyRes)).toContain("No remote MCP servers are currently connected");

      await client.callTool({
        name: "connect_mcp",
        arguments: { alias: "alpha", url: "https://alpha.example/mcp" },
      });
      await client.callTool({
        name: "connect_mcp",
        arguments: { alias: "beta", url: "https://beta.example/mcp" },
      });

      const full = await client.callTool({ name: "list_mcps", arguments: {} });
      expect(getText(full)).toContain("### alpha");
      expect(getText(full)).toContain("### beta");
      expect(getText(full)).toContain("inputSchema:");

      const compact = await client.callTool({
        name: "list_mcps",
        arguments: { includeSchemas: false },
      });
      expect(getText(compact)).toContain("compact mode");
      expect(getText(compact)).not.toContain("inputSchema:");

      const filtered = await client.callTool({
        name: "list_mcps",
        arguments: { alias: "alpha" },
      });
      expect(getText(filtered)).toContain("### alpha");
      expect(getText(filtered)).not.toContain("### beta");

      const missing = await client.callTool({
        name: "list_mcps",
        arguments: { alias: "does-not-exist" },
      });
      expect(missing.isError).toBe(true);
      expect(getText(missing)).toContain("not found");
    } finally {
      await close();
    }
  });

  it("call_tool redacts oversized isError payloads before R2 offload and read_r2_output reads chunks", async () => {
    const { env, logs, r2Store } = createInMemoryEnv();
    const { client, close } = await connectTestClient(env);

    vi.mocked(discoverRemoteMcp).mockResolvedValue({
      resolvedTransport: "streamable-http",
      tools: [{ name: "dump", description: "Dump", inputSchema: { type: "object" } }],
    });

    try {
      await client.callTool({
        name: "connect_mcp",
        arguments: {
          alias: "github",
          url: "https://mcp.github.example/mcp",
          authHeader: "Bearer secret_live_tok_9876",
        },
      });

      const hugeErr =
        `Failed with Bearer secret_live_tok_9876 ` +
        "Z".repeat(LARGE_OUTPUT_THRESHOLD + 200);
      vi.mocked(executeRemoteTool).mockResolvedValueOnce({
        content: [{ type: "text", text: hugeErr }],
        isError: true,
        rawText: hugeErr,
      });

      const callRes = await client.callTool({
        name: "call_tool",
        arguments: { alias: "github", toolName: "dump", args: {} },
      });

      expect(callRes.isError).toBe(true);
      const callText = getText(callRes);
      expect(callText).toContain("[Output Offloaded to R2]");
      expect(callText).not.toContain("secret_live_tok_9876");
      expect(logs).toHaveLength(1);
      expect(logs[0].status).toBe("error");
      expect(String(logs[0].error_message)).not.toContain("secret_live_tok_9876");

      const r2Key = String(logs[0].r2_output_key);
      expect(r2Store.get(r2Key)?.value).not.toContain("secret_live_tok_9876");

      const readRes = await client.callTool({
        name: "read_r2_output",
        arguments: { key: r2Key, offset: 0, limit: 100 },
      });
      expect(readRes.isError).toBeFalsy();
      expect(getText(readRes)).toContain("[REDACTED]");

      const disconnectRes = await client.callTool({
        name: "disconnect_mcp",
        arguments: { alias: "github" },
      });
      expect(disconnectRes.isError).toBeFalsy();
      expect(getText(disconnectRes)).toContain("Disconnected and removed");
    } finally {
      await close();
    }
  });

  it("edit_mcp renames aliases, moves groups, validates collisions/SSRF, and list_mcps filters by group", async () => {
    const { env, servers } = createInMemoryEnv();
    const { client, close } = await connectTestClient(env);

    vi.mocked(discoverRemoteMcp).mockResolvedValue({
      resolvedTransport: "streamable-http",
      tools: [{ name: "ping", description: "Ping", inputSchema: { type: "object" } }],
    });

    try {
      await client.callTool({
        name: "connect_mcp",
        arguments: {
          alias: "gh",
          group: "DevTools",
          description: "GitHub MCP",
          url: "https://mcp.github.example/mcp",
        },
      });
      await client.callTool({
        name: "connect_mcp",
        arguments: {
          alias: "notion",
          group: "Work",
          description: "Notion MCP",
          url: "https://mcp.notion.example/mcp",
        },
      });

      const workList = await client.callTool({
        name: "list_mcps",
        arguments: { group: "Work" },
      });
      expect(getText(workList)).toContain("### notion");
      expect(getText(workList)).not.toContain("### gh");

      const renamed = await client.callTool({
        name: "edit_mcp",
        arguments: {
          alias: "gh",
          newAlias: "github-main",
          group: "Work",
          description: "Moved to Work group",
        },
      });
      expect(renamed.isError).toBeFalsy();
      expect(servers.has("github-main")).toBe(true);
      expect(servers.has("gh")).toBe(false);
      expect(servers.get("github-main")?.group_name).toBe("Work");

      const collision = await client.callTool({
        name: "edit_mcp",
        arguments: { alias: "github-main", newAlias: "notion" },
      });
      expect(collision.isError).toBe(true);
      expect(getText(collision)).toContain("already exists");

      const ssrfEdit = await client.callTool({
        name: "edit_mcp",
        arguments: { alias: "github-main", url: "http://127.0.0.1:8080/mcp" },
      });
      expect(ssrfEdit.isError).toBe(true);
      expect(getText(ssrfEdit)).toContain("Blocked");
    } finally {
      await close();
    }
  });

  it("call_tool resolves OAuth 2.0 encrypted tokens and redacts them on execution failure", async () => {
    const { env, servers } = createInMemoryEnv();
    const { client, close } = await connectTestClient(env);

    const encConfig = await encryptSecret(
      JSON.stringify({
        grantType: "authorization_code",
        authorizationUrl: "https://auth.notion.example/authorize",
        tokenUrl: "https://auth.notion.example/token",
        clientId: "cid-notion",
        clientSecret: "csec_oauth_secret_val",
      }),
      env.ENCRYPTION_KEY,
    );
    const encTokens = await encryptSecret(
      JSON.stringify({
        accessToken: "oauth_live_bearer_secret",
        refreshToken: "oauth_live_refresh_secret",
        tokenType: "Bearer",
        expiresAt: new Date(Date.now() + 3600_000).toISOString(),
      }),
      env.ENCRYPTION_KEY,
    );

    servers.set("notion", {
      id: 99,
      alias: "notion",
      group_name: "Work",
      description: "Notion workspace",
      url: "https://mcp.notion.example/mcp",
      transport_type: "streamable-http",
      auth_type: "oauth2",
      encrypted_auth: null,
      encrypted_oauth_config: encConfig,
      encrypted_oauth_tokens: encTokens,
      oauth_expires_at: new Date(Date.now() + 3600_000).toISOString(),
      tools_cache: JSON.stringify([{ name: "search_pages", description: "Search", inputSchema: { type: "object" } }]),
      status: "active",
      created_at: "2026-12-17 00:00:00",
      updated_at: "2026-12-17 00:00:00",
    });

    vi.mocked(executeRemoteTool).mockResolvedValueOnce({
      content: [{ type: "text", text: "Found 3 pages" }],
      isError: false,
      rawText: "Found 3 pages",
    });

    try {
      const ok = await client.callTool({
        name: "call_tool",
        arguments: { alias: "notion", toolName: "search_pages", args: { query: "roadmap" } },
      });
      expect(ok.isError).toBeFalsy();
      expect(getText(ok)).toContain("Found 3 pages");
      expect(vi.mocked(executeRemoteTool)).toHaveBeenCalledWith({
        url: "https://mcp.notion.example/mcp",
        authHeader: "Bearer oauth_live_bearer_secret",
        transportType: "streamable-http",
        toolName: "search_pages",
        args: { query: "roadmap" },
      });

      vi.mocked(executeRemoteTool).mockRejectedValueOnce(
        new Error("Upstream 401 for oauth_live_bearer_secret and oauth_live_refresh_secret"),
      );
      const errRes = await client.callTool({
        name: "call_tool",
        arguments: { alias: "notion", toolName: "search_pages", args: {} },
      });
      expect(errRes.isError).toBe(true);
      const errText = getText(errRes);
      expect(errText).not.toContain("oauth_live_bearer_secret");
      expect(errText).not.toContain("oauth_live_refresh_secret");
      expect(errText).toContain("[REDACTED]");
    } finally {
      await close();
    }
  });

  it("enforces readOnly + allowedGroups McpAgentContext, logs agent_name, and retries call_tool once on 401 oauth2 errors", async () => {
    const { env, servers, logs } = createInMemoryEnv();

    const encConfig = await encryptSecret(
      JSON.stringify({
        grantType: "authorization_code",
        authorizationUrl: "https://auth.notion.example/authorize",
        tokenUrl: "https://auth.notion.example/token",
        clientId: "cid-notion",
        clientSecret: "csec-notion",
      }),
      env.ENCRYPTION_KEY,
    );
    const encTokens = await encryptSecret(
      JSON.stringify({
        accessToken: "old_revoked_oauth_tok",
        refreshToken: "refresh_tok_live",
        tokenType: "Bearer",
        expiresAt: new Date(Date.now() + 3600_000).toISOString(),
      }),
      env.ENCRYPTION_KEY,
    );

    servers.set("notion", {
      id: 1,
      alias: "notion",
      group_name: "Work",
      description: "",
      url: "https://mcp.notion.example/mcp",
      transport_type: "streamable-http",
      auth_type: "oauth2",
      encrypted_auth: null,
      encrypted_oauth_config: encConfig,
      encrypted_oauth_tokens: encTokens,
      oauth_expires_at: new Date(Date.now() + 3600_000).toISOString(),
      tools_cache: JSON.stringify([{ name: "search", inputSchema: { type: "object" } }]),
      status: "active",
      created_at: "2026-12-17 00:00:00",
      updated_at: "2026-12-17 00:00:00",
    });
    servers.set("github", {
      id: 2,
      alias: "github",
      group_name: "DevTools",
      description: "",
      url: "https://mcp.github.example/mcp",
      transport_type: "streamable-http",
      auth_type: "none",
      encrypted_auth: null,
      encrypted_oauth_config: null,
      encrypted_oauth_tokens: null,
      oauth_expires_at: null,
      tools_cache: JSON.stringify([{ name: "get_repo", inputSchema: { type: "object" } }]),
      status: "active",
      created_at: "2026-12-17 00:00:00",
      updated_at: "2026-12-17 00:00:00",
    });

    const { client, close } = await connectTestClient(env, {
      agentName: "cursor",
      readOnly: true,
      allowedGroups: ["Work"],
    });

    try {
      // Mutating meta-tools blocked in readOnly mode
      for (const [toolName, args] of [
        ["connect_mcp", { alias: "x", url: "https://x.example/mcp" }],
        ["edit_mcp", { alias: "notion", group: "Other" }],
        ["disconnect_mcp", { alias: "notion" }],
      ] as const) {
        const res = await client.callTool({ name: toolName, arguments: args });
        expect(res.isError).toBe(true);
        expect(getText(res)).toContain("Read-only agent mode");
      }

      // list_mcps only exposes Work servers
      const listed = await client.callTool({ name: "list_mcps", arguments: {} });
      expect(getText(listed)).toContain("### notion");
      expect(getText(listed)).not.toContain("### github");

      // call_tool rejects DevTools server
      const deniedCall = await client.callTool({
        name: "call_tool",
        arguments: { alias: "github", toolName: "get_repo", args: {} },
      });
      expect(deniedCall.isError).toBe(true);
      expect(getText(deniedCall)).toContain("Access denied");
      expect(vi.mocked(executeRemoteTool)).not.toHaveBeenCalled();

      // call_tool on notion hits 401 -> forceRefresh -> retries once with fresh token -> succeeds + logs agent_name
      vi.stubGlobal(
        "fetch",
        vi.fn().mockResolvedValueOnce(
          new Response(
            JSON.stringify({
              access_token: "fresh_after_401_tok",
              refresh_token: "refresh_tok_rotated",
              token_type: "Bearer",
              expires_in: 3600,
            }),
            { status: 200, headers: { "content-type": "application/json" } },
          ),
        ),
      );

      vi.mocked(executeRemoteTool)
        .mockRejectedValueOnce(new Error("HTTP 401 Unauthorized"))
        .mockResolvedValueOnce({
          content: [{ type: "text", text: "Recovered result" }],
          isError: false,
          rawText: "Recovered result",
        });

      const okCall = await client.callTool({
        name: "call_tool",
        arguments: { alias: "notion", toolName: "search", args: { q: "spec" } },
      });
      expect(okCall.isError).toBeFalsy();
      expect(getText(okCall)).toContain("Recovered result");
      expect(vi.mocked(executeRemoteTool)).toHaveBeenCalledTimes(2);
      expect(vi.mocked(executeRemoteTool).mock.calls[0]?.[0]?.authHeader).toBe(
        "Bearer old_revoked_oauth_tok",
      );
      expect(vi.mocked(executeRemoteTool).mock.calls[1]?.[0]?.authHeader).toBe(
        "Bearer fresh_after_401_tok",
      );
      expect(logs).toHaveLength(1);
      expect(logs[0]?.agent_name).toBe("cursor");
    } finally {
      vi.unstubAllGlobals();
      await close();
    }
  });
});
