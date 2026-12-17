import { describe, expect, it, vi } from "vitest";
import {
  deleteMcpServer,
  getMcpServerByAlias,
  listExecutionLogs,
  listMcpServers,
  logToolExecution,
  upsertMcpServer,
} from "../src/storage/d1";

function createMockDb() {
  const bind = vi.fn();
  const run = vi.fn();
  const first = vi.fn();
  const all = vi.fn();

  const statement = {
    bind: (...args: unknown[]) => {
      bind(...args);
      return { run, first, all };
    },
    run,
    first,
    all,
  };

  const prepare = vi.fn(() => statement);
  return {
    db: { prepare } as unknown as D1Database,
    prepare,
    bind,
    run,
    first,
    all,
  };
}

describe("D1 storage queries", () => {
  it("upserts MCP servers using parameterized bindings", async () => {
    const { db, prepare, bind, run } = createMockDb();
    run.mockResolvedValue({ success: true });

    await upsertMcpServer(db, {
      alias: "github",
      url: "https://mcp.github.example/mcp",
      transportType: "streamable-http",
      encryptedAuth: "iv:ct",
      toolsCache: [
        {
          name: "list_issues",
          description: "List issues",
          inputSchema: { type: "object" },
        },
      ],
    });

    expect(prepare).toHaveBeenCalledTimes(1);
    expect(bind).toHaveBeenCalledWith(
      "github",
      "https://mcp.github.example/mcp",
      "streamable-http",
      "iv:ct",
      JSON.stringify([
        {
          name: "list_issues",
          description: "List issues",
          inputSchema: { type: "object" },
        },
      ]),
    );
    expect(run).toHaveBeenCalledTimes(1);
  });

  it("returns null when alias is not found", async () => {
    const { db, bind, first } = createMockDb();
    first.mockResolvedValue(null);

    const result = await getMcpServerByAlias(db, "missing");
    expect(bind).toHaveBeenCalledWith("missing");
    expect(result).toBeNull();
  });

  it("projects has_auth boolean and degrades gracefully on corrupted tools_cache", async () => {
    const { db, all } = createMockDb();
    all.mockResolvedValue({
      results: [
        {
          id: 1,
          alias: "github",
          url: "https://mcp.github.example/mcp",
          transport_type: "streamable-http",
          has_auth: 1,
          tools_cache: JSON.stringify([
            { name: "search", description: "Search", inputSchema: { type: "object" } },
            { invalid: true },
          ]),
          status: "active",
          created_at: "2026-12-17 00:00:00",
          updated_at: "2026-12-17 00:00:00",
        },
        {
          id: 2,
          alias: "broken",
          url: "https://mcp.broken.example/sse",
          transport_type: "sse",
          has_auth: 0,
          tools_cache: "{not-valid-json",
          status: "active",
          created_at: "2026-12-17 00:00:00",
          updated_at: "2026-12-17 00:00:00",
        },
      ],
    });

    const list = await listMcpServers(db);
    expect(list).toHaveLength(2);
    expect(list[0].has_auth).toBe(true);
    expect(list[0].tools).toHaveLength(1);
    expect(list[0].tools[0].name).toBe("search");
    expect("encrypted_auth" in list[0]).toBe(false);

    expect(list[1].has_auth).toBe(false);
    expect(list[1].tools).toEqual([]);
  });

  it("returns boolean deletion status from meta.changes", async () => {
    const { db, run } = createMockDb();
    run.mockResolvedValueOnce({ meta: { changes: 1 } });
    expect(await deleteMcpServer(db, "github")).toBe(true);

    run.mockResolvedValueOnce({ meta: { changes: 0 } });
    expect(await deleteMcpServer(db, "missing")).toBe(false);
  });

  it("swallows execution_logs write failures without throwing", async () => {
    const { db, run } = createMockDb();
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    run.mockRejectedValue(new Error("D1 busy"));

    await expect(
      logToolExecution(db, {
        alias: "github",
        tool_name: "list_issues",
        status: "error",
        duration_ms: 42,
        error_message: "boom",
      }),
    ).resolves.toBeUndefined();

    expect(errorSpy).toHaveBeenCalledTimes(1);
  });

  it("records agent_name and falls back safely on un-migrated execution_logs tables", async () => {
    const legacyCalls: string[] = [];
    const legacyDb = {
      prepare(sql: string) {
        return {
          bind(...args: unknown[]) {
            legacyCalls.push(`${sql.trim().split(/\s+/)[0]}:${args.length}`);
            return this;
          },
          async run() {
            if (sql.includes("agent_name")) {
              throw new Error("no such column: agent_name");
            }
            return { success: true, meta: { changes: 1 } };
          },
          async all() {
            if (sql.includes("agent_name")) {
              throw new Error("D1_ERROR: table execution_logs has no column named agent_name");
            }
            return {
              results: [
                {
                  id: 10,
                  alias: "github",
                  tool_name: "get_repo",
                  status: "success",
                  duration_ms: 21,
                  r2_output_key: null,
                  error_message: null,
                  created_at: "2026-12-17 00:00:00",
                },
              ],
            };
          },
        };
      },
    } as unknown as D1Database;

    await logToolExecution(legacyDb, {
      alias: "github",
      tool_name: "get_repo",
      status: "success",
      duration_ms: 21,
      agent_name: "cursor",
    });
    expect(legacyCalls).toEqual(["INSERT:7", "INSERT:6"]);

    const fallbackLogs = await listExecutionLogs(legacyDb, { alias: "github", limit: 10 });
    expect(fallbackLogs).toHaveLength(1);
    expect(fallbackLogs[0].agent_name).toBe("");

    // When filtering specifically by agent on an un-migrated DB, return [] cleanly
    const agentScopedLogs = await listExecutionLogs(legacyDb, { agent: "cursor" });
    expect(agentScopedLogs).toEqual([]);
  });
});
