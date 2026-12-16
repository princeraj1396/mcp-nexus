// Cloudflare D1 queries for servers, tools cache & logs

import type {
  CachedToolSchema,
  ExecutionLogInput,
  McpServerPublicInfo,
  McpServerRecord,
  TransportType,
} from "../types";

interface McpServerListRow {
  id: number;
  alias: string;
  url: string;
  transport_type: TransportType;
  has_auth: number;
  tools_cache: string;
  status: string;
  created_at: string;
  updated_at: string;
}

function parseToolsCache(toolsCacheJson: string): CachedToolSchema[] {
  try {
    const parsed: unknown = JSON.parse(toolsCacheJson);
    if (!Array.isArray(parsed)) {
      return [];
    }
    return parsed.filter(
      (item): item is CachedToolSchema =>
        typeof item === "object" &&
        item !== null &&
        typeof (item as Record<string, unknown>).name === "string" &&
        typeof (item as Record<string, unknown>).inputSchema === "object" &&
        (item as Record<string, unknown>).inputSchema !== null,
    );
  } catch {
    return [];
  }
}

export async function upsertMcpServer(
  db: D1Database,
  params: {
    alias: string;
    url: string;
    transportType: TransportType;
    encryptedAuth: string | null;
    toolsCache: CachedToolSchema[];
  },
): Promise<void> {
  const serializedTools = JSON.stringify(params.toolsCache);

  await db
    .prepare(
      `INSERT INTO mcp_servers (
        alias,
        url,
        transport_type,
        encrypted_auth,
        tools_cache,
        status,
        created_at,
        updated_at
      )
      VALUES (?, ?, ?, ?, ?, 'active', datetime('now'), datetime('now'))
      ON CONFLICT(alias) DO UPDATE SET
        url = excluded.url,
        transport_type = excluded.transport_type,
        encrypted_auth = excluded.encrypted_auth,
        tools_cache = excluded.tools_cache,
        status = 'active',
        updated_at = datetime('now')`,
    )
    .bind(
      params.alias,
      params.url,
      params.transportType,
      params.encryptedAuth,
      serializedTools,
    )
    .run();
}

export async function getMcpServerByAlias(
  db: D1Database,
  alias: string,
): Promise<McpServerRecord | null> {
  const row = await db
    .prepare(
      `SELECT * FROM mcp_servers WHERE alias = ? AND status = 'active' LIMIT 1`,
    )
    .bind(alias)
    .first<McpServerRecord>();

  return row ?? null;
}

export async function listMcpServers(
  db: D1Database,
): Promise<McpServerPublicInfo[]> {
  const result = await db
    .prepare(
      `SELECT
        id,
        alias,
        url,
        transport_type,
        CASE WHEN encrypted_auth IS NOT NULL AND encrypted_auth != '' THEN 1 ELSE 0 END AS has_auth,
        tools_cache,
        status,
        created_at,
        updated_at
      FROM mcp_servers
      WHERE status = 'active'
      ORDER BY alias ASC`,
    )
    .all<McpServerListRow>();

  const rows = result.results ?? [];
  return rows.map((row) => ({
    id: row.id,
    alias: row.alias,
    url: row.url,
    transport_type: row.transport_type,
    has_auth: row.has_auth === 1,
    tools: parseToolsCache(row.tools_cache),
    status: row.status,
    created_at: row.created_at,
    updated_at: row.updated_at,
  }));
}

export async function deleteMcpServer(
  db: D1Database,
  alias: string,
): Promise<boolean> {
  const result = await db
    .prepare(`DELETE FROM mcp_servers WHERE alias = ?`)
    .bind(alias)
    .run();

  return (result.meta?.changes ?? 0) > 0;
}

export async function logToolExecution(
  db: D1Database,
  log: ExecutionLogInput,
): Promise<void> {
  try {
    await db
      .prepare(
        `INSERT INTO execution_logs (
          alias,
          tool_name,
          status,
          duration_ms,
          r2_output_key,
          error_message
        )
        VALUES (?, ?, ?, ?, ?, ?)`,
      )
      .bind(
        log.alias,
        log.tool_name,
        log.status,
        log.duration_ms ?? null,
        log.r2_output_key ?? null,
        log.error_message ?? null,
      )
      .run();
  } catch (error) {
    console.error("Failed to write execution_logs entry:", error);
  }
}
