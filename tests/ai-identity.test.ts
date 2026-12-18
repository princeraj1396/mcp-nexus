import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type {
  AuthType,
  Env,
  ExecutionLogRecord,
  GatewaySettingRecord,
  McpAgentContext,
  McpGroupRecord,
  McpServerRecord,
} from "../src/types";
import { generateShortId } from "../src/utils/crypto";
import {
  DEFAULT_GROUP_NAME,
  MASTER_AI_INSTRUCTION_KEY,
  allocateUniqueShortId,
  deleteMcpGroup,
  getGatewaySetting,
  listGroups,
  resolveMcpServerByIdentifier,
  setGatewaySetting,
  upsertMcpGroup,
} from "../src/storage/d1";

vi.mock("../src/proxy/client", async () => {
  const actual = await vi.importActual<typeof import("../src/proxy/client")>(
    "../src/proxy/client",
  );
  return {
    ...actual,
    discoverRemoteMcp: vi.fn(),
    discoverRemoteMcpForRecord: vi.fn(),
    executeRemoteTool: vi.fn(),
  };
});

import app from "../src/index";
import { discoverRemoteMcp, executeRemoteTool } from "../src/proxy/client";
import { createMasterMcpServer } from "../src/server";

function nowSql(): string {
  return new Date().toISOString().replace("T", " ").slice(0, 19);
}

function createFullAiidEnv() {
  const servers = new Map<string, McpServerRecord>();
  const groups = new Map<string, McpGroupRecord>();
  const settings = new Map<string, GatewaySettingRecord>();
  const logs: ExecutionLogRecord[] = [];
  let nextServerId = 1;
  let nextLogId = 1;

  const db = {
    prepare(sql: string) {
      let bound: unknown[] = [];
      const stmt = {
        bind(...args: unknown[]) {
          bound = args;
          return stmt;
        },
        async run() {
          const ts = nowSql();

          if (sql.includes("INSERT INTO mcp_servers")) {
            const alias = String(bound[0]);
            const existing = servers.get(alias);
            const hasExtendedCols = sql.includes("short_id") && sql.includes("ai_instruction");
            if (hasExtendedCols) {
              const [
                _alias,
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
                shortId,
                aiInstruction,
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
                string,
                string,
              ];
              servers.set(alias, {
                id: existing?.id ?? nextServerId++,
                alias,
                short_id: existing?.short_id || shortId,
                group_name: groupName,
                description,
                ai_instruction: aiInstruction,
                url,
                transport_type: transportType,
                auth_type: authType,
                encrypted_auth: encryptedAuth,
                encrypted_oauth_config: encryptedOAuthConfig,
                encrypted_oauth_tokens: encryptedOAuthTokens,
                oauth_expires_at: oauthExpiresAt,
                tools_cache: toolsCache,
                status: "active",
                created_at: existing?.created_at ?? ts,
                updated_at: ts,
              });
              return { success: true, meta: { changes: 1 } };
            }
          }

          if (sql.includes("UPDATE mcp_servers SET group_name = ?")) {
            const [nextGroup, oldGroup] = bound as [string, string];
            let changes = 0;
            for (const row of servers.values()) {
              if (row.status === "active" && row.group_name === oldGroup) {
                row.group_name = nextGroup;
                row.updated_at = ts;
                changes++;
              }
            }
            return { success: true, meta: { changes } };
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
              if (part.startsWith("updated_at")) {
                updated.updated_at = ts;
                continue;
              }
              const col = part.split("=")[0]?.trim();
              const val = bound[bindIdx++];
              if (col === "alias") updated.alias = String(val);
              if (col === "short_id") updated.short_id = String(val);
              if (col === "group_name") updated.group_name = String(val);
              if (col === "description") updated.description = String(val);
              if (col === "ai_instruction") updated.ai_instruction = String(val);
              if (col === "url") updated.url = String(val);
              if (col === "transport_type") updated.transport_type = val as McpServerRecord["transport_type"];
              if (col === "auth_type") updated.auth_type = val as AuthType;
              if (col === "encrypted_auth") updated.encrypted_auth = val as string | null;
              if (col === "tools_cache") updated.tools_cache = String(val);
            }
            if (updated.alias !== targetAlias) {
              servers.delete(targetAlias);
            }
            servers.set(updated.alias, updated);
            return { success: true, meta: { changes: 1 } };
          }

          if (sql.includes("DELETE FROM mcp_servers")) {
            const deleted = servers.delete(String(bound[0]));
            return { success: true, meta: { changes: deleted ? 1 : 0 } };
          }

          if (sql.includes("INSERT INTO mcp_groups")) {
            const [name, description, aiInstruction] = bound as [string, string, string];
            const prev = groups.get(name);
            groups.set(name, {
              name,
              description,
              ai_instruction: aiInstruction,
              created_at: prev?.created_at ?? ts,
              updated_at: ts,
            });
            return { success: true, meta: { changes: 1 } };
          }

          if (sql.includes("UPDATE mcp_groups")) {
            const [newName, description, aiInstruction, oldName] = bound as [
              string,
              string,
              string,
              string,
            ];
            const prev = groups.get(oldName);
            if (!prev) return { success: true, meta: { changes: 0 } };
            groups.delete(oldName);
            groups.set(newName, {
              name: newName,
              description,
              ai_instruction: aiInstruction,
              created_at: prev.created_at,
              updated_at: ts,
            });
            return { success: true, meta: { changes: 1 } };
          }

          if (sql.includes("DELETE FROM mcp_groups")) {
            const deleted = groups.delete(String(bound[0]));
            return { success: true, meta: { changes: deleted ? 1 : 0 } };
          }

          if (sql.includes("INSERT INTO gateway_settings")) {
            const [key, value] = bound as [string, string];
            settings.set(key, { key, value, updated_at: ts });
            return { success: true, meta: { changes: 1 } };
          }

          if (sql.includes("INSERT INTO execution_logs")) {
            const [alias, tool_name, status, duration_ms, r2_output_key, error_message, agent_name] =
              bound;
            logs.push({
              id: nextLogId++,
              alias: String(alias),
              tool_name: String(tool_name),
              status: status as "success" | "error",
              duration_ms: Number(duration_ms),
              r2_output_key: (r2_output_key as string | null) ?? null,
              error_message: (error_message as string | null) ?? null,
              agent_name: typeof agent_name === "string" ? agent_name : "",
              created_at: ts,
            });
            return { success: true, meta: { changes: 1 } };
          }

          return { success: true, meta: { changes: 0 } };
        },
        async first() {
          if (sql.includes("FROM mcp_servers") && sql.includes("UPPER(short_id) = UPPER(?)")) {
            const needle = String(bound[0] ?? "").toUpperCase();
            return (
              Array.from(servers.values()).find(
                (r) => r.status === "active" && (r.short_id ?? "").toUpperCase() === needle,
              ) ?? null
            );
          }
          if (sql.includes("SELECT id FROM mcp_servers WHERE UPPER(short_id)")) {
            const needle = String(bound[0] ?? "").toUpperCase();
            const found = Array.from(servers.values()).find(
              (r) => (r.short_id ?? "").toUpperCase() === needle,
            );
            return found ? { id: found.id } : null;
          }
          if (sql.includes("FROM mcp_servers")) {
            return servers.get(String(bound[0])) ?? null;
          }
          if (sql.includes("FROM mcp_groups")) {
            return groups.get(String(bound[0])) ?? null;
          }
          if (sql.includes("FROM gateway_settings")) {
            return settings.get(String(bound[0])) ?? null;
          }
          return null;
        },
        async all() {
          if (sql.includes("GROUP BY group_name")) {
            const counts = new Map<string, number>();
            for (const row of servers.values()) {
              if (row.status !== "active") continue;
              const name = row.group_name ?? DEFAULT_GROUP_NAME;
              counts.set(name, (counts.get(name) ?? 0) + 1);
            }
            return {
              results: Array.from(counts.entries())
                .sort(([a], [b]) => a.localeCompare(b))
                .map(([name, count]) => ({ name, count })),
            };
          }
          if (sql.includes("FROM mcp_groups")) {
            return {
              results: Array.from(groups.values()).sort((a, b) => a.name.localeCompare(b.name)),
            };
          }
          if (sql.includes("FROM mcp_servers")) {
            const filterGroup = sql.includes("AND group_name = ?") ? String(bound[0]) : undefined;
            return {
              results: Array.from(servers.values())
                .filter((r) => r.status === "active" && (!filterGroup || r.group_name === filterGroup))
                .sort((a, b) => a.alias.localeCompare(b.alias))
                .map((r) => ({
                  id: r.id,
                  alias: r.alias,
                  short_id: r.short_id ?? "",
                  group_name: r.group_name ?? DEFAULT_GROUP_NAME,
                  description: r.description ?? "",
                  ai_instruction: r.ai_instruction ?? "",
                  url: r.url,
                  transport_type: r.transport_type,
                  auth_type: r.auth_type ?? "none",
                  has_auth: r.encrypted_auth || r.encrypted_oauth_tokens ? 1 : 0,
                  has_oauth_tokens: r.encrypted_oauth_tokens ? 1 : 0,
                  oauth_expires_at: r.oauth_expires_at ?? null,
                  tools_cache: r.tools_cache,
                  status: r.status,
                  created_at: r.created_at,
                  updated_at: r.updated_at,
                })),
            };
          }
          return { results: [] };
        },
      };
      return stmt;
    },
  } as unknown as D1Database;

  const storage = {
    async put() {},
    async get() {
      return null;
    },
  } as unknown as R2Bucket;

  const env: Env = {
    DB: db,
    STORAGE: storage,
    SECRET_SLUG: "aiid-secret-slug-test",
    ENCRYPTION_KEY: "aiid-encryption-key-test-32bytes",
    ADMIN_USERNAME: "admin",
    ADMIN_PASSWORD: "StrongPassword!123",
  };

  return { env, servers, groups, settings, logs };
}

async function loginCookie(env: Env): Promise<string> {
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
        username: env.ADMIN_USERNAME,
        password: env.ADMIN_PASSWORD,
      }),
    },
    env,
  );
  expect(res.status).toBe(200);
  return (res.headers.get("set-cookie") ?? "").split(";")[0] ?? "";
}

async function connectMcp(env: Env, context?: McpAgentContext) {
  const server = createMasterMcpServer(env, context);
  const client = new Client({ name: "aiid-test-client", version: "1.0.0" });
  const [ct, st] = InMemoryTransport.createLinkedPair();
  await server.connect(st);
  await client.connect(ct);
  return {
    client,
    close: async () => {
      await client.close();
      await server.close();
    },
  };
}

function getToolText(result: Awaited<ReturnType<Client["callTool"]>>): string {
  const content = result.content as Array<{ type: string; text?: string }>;
  return content.map((c) => c.text ?? "").join("\n");
}

describe("AI-Identity & Instructions (AIID) End-to-End", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("generates unambiguous 5-char uppercase short_ids via Web Crypto", () => {
    const alphabet = /^[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{5}$/;
    const seen = new Set<string>();
    for (let i = 0; i < 200; i++) {
      const id = generateShortId(5);
      expect(id).toMatch(alphabet);
      expect(id).not.toMatch(/[0O1I]/);
      seen.add(id);
    }
    expect(seen.size).toBeGreaterThan(195);
  });

  it("supports D1 short_id allocation, dual resolution, group CRUD, gateway settings & legacy fallbacks", async () => {
    const { env, servers } = createFullAiidEnv();

    const firstId = await allocateUniqueShortId(env.DB);
    expect(firstId).toMatch(/^[A-Z0-9]{5}$/);

    servers.set("docs", {
      id: 1,
      alias: "docs",
      short_id: "K7M9P",
      group_name: "Research",
      description: "Docs lookup",
      ai_instruction: "Use for API docs.",
      url: "https://docs.example/mcp",
      transport_type: "streamable-http",
      auth_type: "none",
      encrypted_auth: null,
      encrypted_oauth_config: null,
      encrypted_oauth_tokens: null,
      oauth_expires_at: null,
      tools_cache: "[]",
      status: "active",
      created_at: nowSql(),
      updated_at: nowSql(),
    });

    // Dual lookup by alias and case-insensitive 5-char short_id
    expect((await resolveMcpServerByIdentifier(env.DB, "docs"))?.alias).toBe("docs");
    expect((await resolveMcpServerByIdentifier(env.DB, "k7m9p"))?.alias).toBe("docs");
    expect(await resolveMcpServerByIdentifier(env.DB, "ZZZZZ")).toBeNull();

    // Group metadata CRUD + rename reassignment + safe delete fallback to General
    await upsertMcpGroup(env.DB, {
      name: "Research",
      description: "Documentation & search servers",
      aiInstruction: "Prefer Research servers before answering API questions.",
    });
    const initialGroups = await listGroups(env.DB);
    expect(initialGroups).toEqual([
      {
        name: "Research",
        count: 1,
        description: "Documentation & search servers",
        ai_instruction: "Prefer Research servers before answering API questions.",
      },
    ]);

    await upsertMcpGroup(env.DB, { name: "Research", newName: "DocsHub" });
    expect(servers.get("docs")?.group_name).toBe("DocsHub");

    await expect(deleteMcpGroup(env.DB, DEFAULT_GROUP_NAME)).rejects.toThrow(/cannot be deleted/i);
    const delRes = await deleteMcpGroup(env.DB, "DocsHub");
    expect(delRes).toEqual({ deleted: true, reassignedCount: 1 });
    expect(servers.get("docs")?.group_name).toBe(DEFAULT_GROUP_NAME);

    // Gateway settings round-trip
    expect(await getGatewaySetting(env.DB, MASTER_AI_INSTRUCTION_KEY)).toBeNull();
    const savedSetting = await setGatewaySetting(
      env.DB,
      MASTER_AI_INSTRUCTION_KEY,
      "Always call list_mcps first.",
    );
    expect(savedSetting.value).toBe("Always call list_mcps first.");
    expect((await getGatewaySetting(env.DB, MASTER_AI_INSTRUCTION_KEY))?.value).toBe(
      "Always call list_mcps first.",
    );

    // Legacy un-migrated DB graceful read fallback
    const legacyDb = {
      prepare() {
        return {
          bind() {
            return this;
          },
          async first() {
            throw new Error("no such table: gateway_settings");
          },
          async all() {
            throw new Error("no such table: mcp_groups");
          },
        };
      },
    } as unknown as D1Database;
    expect(await getGatewaySetting(legacyDb, MASTER_AI_INSTRUCTION_KEY)).toBeNull();
  });

  it("delivers Master Entry Instructions, scope-isolated group headers, and routes meta-tools by short_id", async () => {
    const { env, servers, logs } = createFullAiidEnv();

    await upsertMcpGroup(env.DB, {
      name: "Research",
      description: "Doc lookup servers",
      aiInstruction: "Use for factual reference checks.",
    });
    await upsertMcpGroup(env.DB, {
      name: "PrivateOps",
      description: "Internal admin servers",
      aiInstruction: "SECRET_INTERNAL_OPS_RULE",
    });

    vi.mocked(discoverRemoteMcp).mockResolvedValue({
      resolvedTransport: "streamable-http",
      tools: [{ name: "search_docs", description: "Search docs", inputSchema: { type: "object" } }],
    });
    vi.mocked(executeRemoteTool).mockResolvedValue({
      content: [{ type: "text", text: "Doc result" }],
      isError: false,
      rawText: "Doc result",
    });

    const masterPrompt = "Always inspect short IDs before calling call_tool.";
    const { client, close } = await connectMcp(env, {
      agentName: "planner",
      allowedGroups: ["Research"],
      masterInstruction: masterPrompt,
    });

    try {
      // Native MCP initialize.instructions populated
      expect(client.getInstructions()).toContain(masterPrompt);

      // connect_mcp assigns short_id and stores aiInstruction
      const connRes = await client.callTool({
        name: "connect_mcp",
        arguments: {
          alias: "docs-hub",
          group: "Research",
          description: "Official API docs",
          aiInstruction: "Query this server first for SDK behavior.",
          url: "https://docs.example/mcp",
        },
      });
      expect(connRes.isError).toBeFalsy();
      const shortId = servers.get("docs-hub")?.short_id ?? "";
      expect(shortId).toMatch(/^[A-Z0-9]{5}$/);
      expect(getToolText(connRes)).toContain(shortId);

      // Seed an out-of-scope server in PrivateOps to test group instruction isolation
      servers.set("ops-box", {
        id: 2,
        alias: "ops-box",
        short_id: "OPS99",
        group_name: "PrivateOps",
        description: "Hidden",
        ai_instruction: "Hidden rule",
        url: "https://ops.example/mcp",
        transport_type: "streamable-http",
        auth_type: "none",
        encrypted_auth: null,
        encrypted_oauth_config: null,
        encrypted_oauth_tokens: null,
        oauth_expires_at: null,
        tools_cache: "[]",
        status: "active",
        created_at: nowSql(),
        updated_at: nowSql(),
      });

      // list_mcps includes Master Gateway Instruction, Research identity, short_id, and hides PrivateOps
      const listRes = await client.callTool({ name: "list_mcps", arguments: {} });
      const listText = getToolText(listRes);
      expect(listText).toContain("[Master Gateway Instruction]");
      expect(listText).toContain(masterPrompt);
      expect(listText).toContain("[Group Identity & Instructions]");
      expect(listText).toContain("Use for factual reference checks.");
      expect(listText).toContain(shortId);
      expect(listText).toContain("Query this server first for SDK behavior.");
      expect(listText).not.toContain("SECRET_INTERNAL_OPS_RULE");
      expect(listText).not.toContain("ops-box");

      // call_tool accepts lowercase short_id and logs canonical alias
      const callRes = await client.callTool({
        name: "call_tool",
        arguments: { alias: shortId.toLowerCase(), toolName: "search_docs", args: {} },
      });
      expect(callRes.isError).toBeFalsy();
      expect(getToolText(callRes)).toContain("Doc result");
      expect(logs[0]?.alias).toBe("docs-hub");
      expect(logs[0]?.agent_name).toBe("planner");

      // edit_mcp accepts short_id
      const editRes = await client.callTool({
        name: "edit_mcp",
        arguments: { alias: shortId, aiInstruction: "Updated AI guideline." },
      });
      expect(editRes.isError).toBeFalsy();
      expect(servers.get("docs-hub")?.ai_instruction).toBe("Updated AI guideline.");

      // disconnect_mcp accepts short_id
      const discRes = await client.callTool({
        name: "disconnect_mcp",
        arguments: { alias: shortId.toLowerCase() },
      });
      expect(discRes.isError).toBeFalsy();
      expect(servers.has("docs-hub")).toBe(false);
    } finally {
      await close();
    }
  });

  it("exposes AI Identity CRUD, dual server lookup, Master Instructions API & UI markers", async () => {
    const { env } = createFullAiidEnv();

    // Auth guard
    expect((await app.request("http://localhost/api/admin/groups", {}, env)).status).toBe(401);
    expect((await app.request("http://localhost/api/admin/instructions", {}, env)).status).toBe(401);

    const cookie = await loginCookie(env);
    const headers = {
      "content-type": "application/json",
      host: "localhost",
      origin: "http://localhost",
      cookie,
    };

    // CSRF guard on mutating endpoint
    const csrf = await app.request(
      "http://localhost/api/admin/instructions",
      {
        method: "PUT",
        headers: { ...headers, origin: "https://evil.example" },
        body: JSON.stringify({ masterInstruction: "bad" }),
      },
      env,
    );
    expect(csrf.status).toBe(403);

    // Master Instructions validation (> 10,000 chars rejected) + PUT/GET round-trip
    const tooLong = await app.request(
      "http://localhost/api/admin/instructions",
      {
        method: "PUT",
        headers,
        body: JSON.stringify({ masterInstruction: "x".repeat(10_001) }),
      },
      env,
    );
    expect(tooLong.status).toBe(400);

    const putInstr = await app.request(
      "http://localhost/api/admin/instructions",
      {
        method: "PUT",
        headers,
        body: JSON.stringify({ masterInstruction: "Start with list_mcps and prefer short IDs." }),
      },
      env,
    );
    expect(putInstr.status).toBe(200);

    const getInstr = (await (
      await app.request("http://localhost/api/admin/instructions", { headers }, env)
    ).json()) as { masterInstruction: string; updatedAt: string | null };
    expect(getInstr.masterInstruction).toBe("Start with list_mcps and prefer short IDs.");
    expect(getInstr.updatedAt).toBeTruthy();

    // Group Identity CRUD + General protection + 409 conflict
    const g1 = await app.request(
      "http://localhost/api/admin/groups",
      {
        method: "POST",
        headers,
        body: JSON.stringify({
          name: "Research",
          description: "Web & docs MCPs",
          aiInstruction: "Use for citations.",
        }),
      },
      env,
    );
    expect(g1.status).toBe(201);

    const g2 = await app.request(
      "http://localhost/api/admin/groups",
      {
        method: "POST",
        headers,
        body: JSON.stringify({ name: "Coding" }),
      },
      env,
    );
    expect(g2.status).toBe(201);

    // Conflict when renaming Research -> Coding
    const conflict = await app.request(
      "http://localhost/api/admin/groups/Research",
      {
        method: "PATCH",
        headers,
        body: JSON.stringify({ newName: "Coding" }),
      },
      env,
    );
    expect(conflict.status).toBe(409);

    // Default General rename & delete blocked (seed General metadata first so route hits rename guard instead of 404)
    expect(
      (
        await app.request(
          "http://localhost/api/admin/groups",
          {
            method: "POST",
            headers,
            body: JSON.stringify({ name: "General", description: "Default group" }),
          },
          env,
        )
      ).status,
    ).toBe(201);
    expect(
      (
        await app.request(
          "http://localhost/api/admin/groups/General",
          { method: "PATCH", headers, body: JSON.stringify({ newName: "Other" }) },
          env,
        )
      ).status,
    ).toBe(400);
    expect(
      (
        await app.request(
          "http://localhost/api/admin/groups/General",
          { method: "DELETE", headers },
          env,
        )
      ).status,
    ).toBe(400);

    // Create server with aiInstruction, verify overview, search by short_id, PATCH/DELETE by short_id
    const createSrv = await app.request(
      "http://localhost/api/admin/servers",
      {
        method: "POST",
        headers,
        body: JSON.stringify({
          alias: "docs-srv",
          group: "Research",
          url: "https://docs.example/mcp",
          description: "API docs",
          aiInstruction: "Cite exact endpoint paths.",
          authType: "none",
          testConnection: false,
        }),
      },
      env,
    );
    expect(createSrv.status).toBe(201);
    const createdJson = (await createSrv.json()) as {
      server: { alias: string; short_id: string; ai_instruction: string };
    };
    const sid = createdJson.server.short_id;
    expect(sid).toMatch(/^[A-Z0-9]{5}$/);
    expect(createdJson.server.ai_instruction).toBe("Cite exact endpoint paths.");

    const overview = (await (
      await app.request("http://localhost/api/admin/overview", { headers }, env)
    ).json()) as {
      hasMasterInstruction: boolean;
      stats: { hasMasterInstruction: boolean };
      groups: Array<{ name: string; count: number; description?: string; ai_instruction?: string }>;
    };
    expect(overview.hasMasterInstruction).toBe(true);
    expect(overview.stats.hasMasterInstruction).toBe(true);
    expect(overview.groups.find((g) => g.name === "Research")?.ai_instruction).toBe(
      "Use for citations.",
    );

    // Search by short_id and ai_instruction
    const bySid = (await (
      await app.request(`http://localhost/api/admin/servers?q=${sid.toLowerCase()}`, { headers }, env)
    ).json()) as { servers: Array<{ alias: string }> };
    expect(bySid.servers.map((s) => s.alias)).toEqual(["docs-srv"]);

    const byInstr = (await (
      await app.request("http://localhost/api/admin/servers?q=endpoint+paths", { headers }, env)
    ).json()) as { servers: Array<{ alias: string }> };
    expect(byInstr.servers.map((s) => s.alias)).toEqual(["docs-srv"]);

    // PATCH by short_id
    const patchBySid = await app.request(
      `http://localhost/api/admin/servers/${sid}`,
      {
        method: "PATCH",
        headers,
        body: JSON.stringify({ aiInstruction: "Updated via short_id." }),
      },
      env,
    );
    expect(patchBySid.status).toBe(200);

    // Delete Research group -> moves docs-srv to General
    const delGroup = (await (
      await app.request(
        "http://localhost/api/admin/groups/Research",
        { method: "DELETE", headers },
        env,
      )
    ).json()) as { deleted: boolean; reassignedCount: number };
    expect(delGroup.deleted).toBe(true);
    expect(delGroup.reassignedCount).toBe(1);

    // Delete server by short_id
    const delBySid = await app.request(
      `http://localhost/api/admin/servers/${sid.toLowerCase()}`,
      { method: "DELETE", headers },
      env,
    );
    expect(delBySid.status).toBe(200);

    // Control Panel HTML smoke check (CSP-pure, zero external scripts/links)
    const uiRes = await app.request("http://localhost/admin", {}, env);
    expect(uiRes.status).toBe(200);
    const html = await uiRes.text();
    for (const marker of [
      "add-group-btn",
      "group-modal-backdrop",
      "delete-group-modal-backdrop",
      "group-context-banner",
      "nav-instructions-btn",
      "instructions-view",
      "master-instruction-input",
      "srv-ai-instruction",
      "srv-short-id-pill",
      "short-id-badge",
      '<select id="srv-group"',
    ]) {
      expect(html).toContain(marker);
    }
    expect(html).not.toContain('list="group-suggestions"');
    expect(html).not.toMatch(/<script[^>]+src=/i);
    expect(html).not.toMatch(/<link[^>]+href=["']https?:/i);
  });
});
