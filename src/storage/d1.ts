// Cloudflare D1 queries for servers, groups, OAuth state, tools cache & logs

import type {
  AdminConfigRecord,
  AuthType,
  CachedToolSchema,
  ExecutionLogInput,
  ExecutionLogRecord,
  McpGroupSummary,
  McpServerPublicInfo,
  McpServerRecord,
  OAuthStateRecord,
  OAuthStatus,
  TransportType,
} from "../types";

export const DEFAULT_GROUP_NAME = "General";
const GROUP_NAME_REGEX = /^[a-zA-Z0-9 _.-]{1,40}$/;

interface McpServerListRow {
  id: number;
  alias: string;
  group_name?: string;
  description?: string;
  url: string;
  transport_type: TransportType;
  auth_type?: AuthType;
  has_auth: number;
  has_oauth_tokens?: number;
  oauth_expires_at?: string | null;
  tools_cache: string;
  status: string;
  created_at: string;
  updated_at: string;
}

export function normalizeGroupName(group?: string): string {
  if (group === undefined) {
    return DEFAULT_GROUP_NAME;
  }
  const normalized = group.trim().replace(/\s+/g, " ");
  if (normalized.length === 0) {
    return DEFAULT_GROUP_NAME;
  }
  if (!GROUP_NAME_REGEX.test(normalized)) {
    throw new Error(
      "Invalid group name. Use 1-40 characters (letters, numbers, spaces, '.', '_', '-').",
    );
  }
  return normalized;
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

function resolveOAuthStatus(
  authType: AuthType,
  hasOAuthTokens: boolean,
  oauthExpiresAt: string | null,
): OAuthStatus {
  if (authType !== "oauth2") {
    return "not_applicable";
  }
  if (!hasOAuthTokens) {
    return "pending";
  }
  if (oauthExpiresAt) {
    const expiresMs = Date.parse(oauthExpiresAt);
    if (Number.isFinite(expiresMs) && expiresMs <= Date.now()) {
      return "expired";
    }
  }
  return "connected";
}

export interface UpsertMcpServerParams {
  alias: string;
  url: string;
  transportType: TransportType;
  encryptedAuth: string | null;
  toolsCache: CachedToolSchema[];
  groupName?: string;
  description?: string;
  authType?: AuthType;
  encryptedOAuthConfig?: string | null;
  encryptedOAuthTokens?: string | null;
  oauthExpiresAt?: string | null;
}

export async function upsertMcpServer(
  db: D1Database,
  params: UpsertMcpServerParams,
): Promise<void> {
  const serializedTools = JSON.stringify(params.toolsCache);
  const hasExtendedFields =
    params.groupName !== undefined ||
    params.description !== undefined ||
    params.authType !== undefined ||
    params.encryptedOAuthConfig !== undefined ||
    params.encryptedOAuthTokens !== undefined ||
    params.oauthExpiresAt !== undefined;

  if (!hasExtendedFields) {
    await db
      .prepare(
        `INSERT INTO mcp_servers (
          alias,
          url,
          transport_type,
          auth_type,
          encrypted_auth,
          tools_cache,
          status,
          created_at,
          updated_at
        )
        VALUES (?1, ?2, ?3, CASE WHEN ?4 IS NOT NULL AND ?4 != '' THEN 'bearer' ELSE 'none' END, ?4, ?5, 'active', datetime('now'), datetime('now'))
        ON CONFLICT(alias) DO UPDATE SET
          url = excluded.url,
          transport_type = excluded.transport_type,
          auth_type = CASE WHEN excluded.encrypted_auth IS NOT NULL AND excluded.encrypted_auth != '' THEN 'bearer' ELSE 'none' END,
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
    return;
  }

  const groupName = normalizeGroupName(params.groupName);
  const description = (params.description ?? "").trim().slice(0, 500);
  const authType: AuthType =
    params.authType ?? (params.encryptedAuth ? "bearer" : "none");

  await db
    .prepare(
      `INSERT INTO mcp_servers (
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
        status,
        created_at,
        updated_at
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active', datetime('now'), datetime('now'))
      ON CONFLICT(alias) DO UPDATE SET
        group_name = excluded.group_name,
        description = excluded.description,
        url = excluded.url,
        transport_type = excluded.transport_type,
        auth_type = excluded.auth_type,
        encrypted_auth = excluded.encrypted_auth,
        encrypted_oauth_config = excluded.encrypted_oauth_config,
        encrypted_oauth_tokens = excluded.encrypted_oauth_tokens,
        oauth_expires_at = excluded.oauth_expires_at,
        tools_cache = excluded.tools_cache,
        status = 'active',
        updated_at = datetime('now')`,
    )
    .bind(
      params.alias,
      groupName,
      description,
      params.url,
      params.transportType,
      authType,
      params.encryptedAuth,
      params.encryptedOAuthConfig ?? null,
      params.encryptedOAuthTokens ?? null,
      params.oauthExpiresAt ?? null,
      serializedTools,
    )
    .run();
}

export interface UpdateMcpServerMetaPatch {
  newAlias?: string;
  groupName?: string;
  description?: string;
  url?: string;
  transportType?: TransportType;
  authType?: AuthType;
  encryptedAuth?: string | null;
  encryptedOAuthConfig?: string | null;
  encryptedOAuthTokens?: string | null;
  oauthExpiresAt?: string | null;
  toolsCache?: CachedToolSchema[];
}

export async function updateMcpServerMeta(
  db: D1Database,
  alias: string,
  patch: UpdateMcpServerMetaPatch,
): Promise<boolean> {
  const assignments: string[] = [];
  const bindings: unknown[] = [];

  if (patch.newAlias !== undefined) {
    assignments.push("alias = ?");
    bindings.push(patch.newAlias);
  }
  if (patch.groupName !== undefined) {
    assignments.push("group_name = ?");
    bindings.push(normalizeGroupName(patch.groupName));
  }
  if (patch.description !== undefined) {
    assignments.push("description = ?");
    bindings.push(patch.description.trim().slice(0, 500));
  }
  if (patch.url !== undefined) {
    assignments.push("url = ?");
    bindings.push(patch.url);
  }
  if (patch.transportType !== undefined) {
    assignments.push("transport_type = ?");
    bindings.push(patch.transportType);
  }
  if (patch.authType !== undefined) {
    assignments.push("auth_type = ?");
    bindings.push(patch.authType);
  }
  if (patch.encryptedAuth !== undefined) {
    assignments.push("encrypted_auth = ?");
    bindings.push(patch.encryptedAuth);
  }
  if (patch.encryptedOAuthConfig !== undefined) {
    assignments.push("encrypted_oauth_config = ?");
    bindings.push(patch.encryptedOAuthConfig);
  }
  if (patch.encryptedOAuthTokens !== undefined) {
    assignments.push("encrypted_oauth_tokens = ?");
    bindings.push(patch.encryptedOAuthTokens);
  }
  if (patch.oauthExpiresAt !== undefined) {
    assignments.push("oauth_expires_at = ?");
    bindings.push(patch.oauthExpiresAt);
  }
  if (patch.toolsCache !== undefined) {
    assignments.push("tools_cache = ?");
    bindings.push(JSON.stringify(patch.toolsCache));
  }

  if (assignments.length === 0) {
    return false;
  }

  assignments.push("updated_at = datetime('now')");
  bindings.push(alias);

  const result = await db
    .prepare(
      `UPDATE mcp_servers SET ${assignments.join(", ")} WHERE alias = ? AND status = 'active'`,
    )
    .bind(...bindings)
    .run();

  return (result.meta?.changes ?? 0) > 0;
}

export async function updateOAuthTokens(
  db: D1Database,
  alias: string,
  encryptedOAuthTokens: string | null,
  oauthExpiresAt: string | null,
): Promise<boolean> {
  const result = await db
    .prepare(
      `UPDATE mcp_servers
       SET encrypted_oauth_tokens = ?,
           oauth_expires_at = ?,
           updated_at = datetime('now')
       WHERE alias = ? AND status = 'active'`,
    )
    .bind(encryptedOAuthTokens, oauthExpiresAt, alias)
    .run();

  return (result.meta?.changes ?? 0) > 0;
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
  filter?: { group?: string },
): Promise<McpServerPublicInfo[]> {
  const trimmedGroup = filter?.group?.trim();
  const baseSelect = `SELECT
        id,
        alias,
        group_name,
        description,
        url,
        transport_type,
        auth_type,
        CASE WHEN (encrypted_auth IS NOT NULL AND encrypted_auth != '') OR (encrypted_oauth_tokens IS NOT NULL AND encrypted_oauth_tokens != '') THEN 1 ELSE 0 END AS has_auth,
        CASE WHEN encrypted_oauth_tokens IS NOT NULL AND encrypted_oauth_tokens != '' THEN 1 ELSE 0 END AS has_oauth_tokens,
        oauth_expires_at,
        tools_cache,
        status,
        created_at,
        updated_at
      FROM mcp_servers`;

  const result =
    trimmedGroup && trimmedGroup.length > 0
      ? await db
          .prepare(
            `${baseSelect}
             WHERE status = 'active' AND group_name = ?
             ORDER BY alias ASC`,
          )
          .bind(normalizeGroupName(trimmedGroup))
          .all<McpServerListRow>()
      : await db
          .prepare(
            `${baseSelect}
             WHERE status = 'active'
             ORDER BY alias ASC`,
          )
          .all<McpServerListRow>();

  const rows = result.results ?? [];
  return rows.map((row) => {
    const authType: AuthType =
      row.auth_type && row.auth_type !== "none"
        ? row.auth_type
        : row.has_auth === 1
          ? "bearer"
          : "none";
    const hasOAuthTokens = row.has_oauth_tokens === 1;
    const oauthExpiresAt = row.oauth_expires_at ?? null;
    const hasAuth =
      row.has_auth === 1 || (authType === "oauth2" && hasOAuthTokens);

    return {
      id: row.id,
      alias: row.alias,
      group_name: row.group_name ?? DEFAULT_GROUP_NAME,
      description: row.description ?? "",
      url: row.url,
      transport_type: row.transport_type,
      auth_type: authType,
      has_auth: hasAuth,
      oauth_status: resolveOAuthStatus(authType, hasOAuthTokens, oauthExpiresAt),
      oauth_expires_at: oauthExpiresAt,
      tools: parseToolsCache(row.tools_cache),
      status: row.status,
      created_at: row.created_at,
      updated_at: row.updated_at,
    };
  });
}

export async function listGroups(db: D1Database): Promise<McpGroupSummary[]> {
  const result = await db
    .prepare(
      `SELECT group_name AS name, COUNT(*) AS count
       FROM mcp_servers
       WHERE status = 'active'
       GROUP BY group_name
       ORDER BY group_name ASC`,
    )
    .all<{ name: string; count: number }>();

  return (result.results ?? []).map((row) => ({
    name: row.name || DEFAULT_GROUP_NAME,
    count: Number(row.count ?? 0),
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

function isMissingAgentNameColumnError(error: unknown): boolean {
  const msg = error instanceof Error ? error.message : String(error);
  return /no such column:\s*agent_name|has no column named\s+agent_name/i.test(
    msg,
  );
}

export async function logToolExecution(
  db: D1Database,
  log: ExecutionLogInput,
): Promise<void> {
  const agentName = (log.agent_name ?? "").trim().slice(0, 64);
  try {
    await db
      .prepare(
        `INSERT INTO execution_logs (
          alias,
          tool_name,
          status,
          duration_ms,
          r2_output_key,
          error_message,
          agent_name
        )
        VALUES (?, ?, ?, ?, ?, ?, ?)`,
      )
      .bind(
        log.alias,
        log.tool_name,
        log.status,
        log.duration_ms ?? null,
        log.r2_output_key ?? null,
        log.error_message ?? null,
        agentName,
      )
      .run();
  } catch (error) {
    if (isMissingAgentNameColumnError(error)) {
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
        return;
      } catch (fallbackError) {
        console.error(
          "Failed to write execution_logs entry (legacy fallback):",
          fallbackError,
        );
        return;
      }
    }
    console.error("Failed to write execution_logs entry:", error);
  }
}

export async function listExecutionLogs(
  db: D1Database,
  options?: { alias?: string; agent?: string; limit?: number },
): Promise<ExecutionLogRecord[]> {
  const rawLimit = options?.limit ?? 50;
  const safeLimit = Number.isFinite(rawLimit)
    ? Math.min(200, Math.max(1, Math.floor(rawLimit)))
    : 50;
  const trimmedAlias = options?.alias?.trim();
  const trimmedAgent = options?.agent?.trim();

  const clauses: string[] = [];
  const bindings: unknown[] = [];

  if (trimmedAlias && trimmedAlias.length > 0) {
    clauses.push("alias = ?");
    bindings.push(trimmedAlias);
  }
  if (trimmedAgent && trimmedAgent.length > 0) {
    clauses.push("agent_name = ?");
    bindings.push(trimmedAgent);
  }

  const whereClause =
    clauses.length > 0 ? `WHERE ${clauses.join(" AND ")}` : "";

  try {
    const result = await db
      .prepare(
        `SELECT id, alias, tool_name, status, duration_ms, r2_output_key, error_message, agent_name, created_at
         FROM execution_logs
         ${whereClause}
         ORDER BY id DESC
         LIMIT ?`,
      )
      .bind(...bindings, safeLimit)
      .all<ExecutionLogRecord>();

    return (result.results ?? []).map((row) => ({
      ...row,
      agent_name: typeof row.agent_name === "string" ? row.agent_name : "",
    }));
  } catch (error) {
    if (!isMissingAgentNameColumnError(error)) {
      throw error;
    }

    if (trimmedAgent && trimmedAgent.length > 0) {
      return [];
    }

    const legacyResult =
      trimmedAlias && trimmedAlias.length > 0
        ? await db
            .prepare(
              `SELECT id, alias, tool_name, status, duration_ms, r2_output_key, error_message, created_at
               FROM execution_logs
               WHERE alias = ?
               ORDER BY id DESC
               LIMIT ?`,
            )
            .bind(trimmedAlias, safeLimit)
            .all<ExecutionLogRecord>()
        : await db
            .prepare(
              `SELECT id, alias, tool_name, status, duration_ms, r2_output_key, error_message, created_at
               FROM execution_logs
               ORDER BY id DESC
               LIMIT ?`,
            )
            .bind(safeLimit)
            .all<ExecutionLogRecord>();

    return (legacyResult.results ?? []).map((row) => ({
      ...row,
      agent_name: "",
    }));
  }
}

export async function saveOAuthState(
  db: D1Database,
  record: OAuthStateRecord,
): Promise<void> {
  await db
    .prepare(
      `INSERT INTO oauth_states (state, alias, code_verifier, redirect_uri, expires_at)
       VALUES (?, ?, ?, ?, ?)`,
    )
    .bind(
      record.state,
      record.alias,
      record.code_verifier,
      record.redirect_uri,
      record.expires_at,
    )
    .run();
}

export async function consumeOAuthState(
  db: D1Database,
  state: string,
): Promise<OAuthStateRecord | null> {
  const record = await db
    .prepare(
      `SELECT state, alias, code_verifier, redirect_uri, expires_at, created_at
       FROM oauth_states
       WHERE state = ?
       LIMIT 1`,
    )
    .bind(state)
    .first<OAuthStateRecord>();

  await db
    .prepare(`DELETE FROM oauth_states WHERE state = ? OR expires_at <= ?`)
    .bind(state, new Date().toISOString())
    .run();

  if (!record) {
    return null;
  }

  const expiresMs = Date.parse(record.expires_at);
  if (Number.isFinite(expiresMs) && expiresMs <= Date.now()) {
    return null;
  }

  return record;
}

export async function getAdminConfig(
  db: D1Database,
): Promise<AdminConfigRecord | null> {
  try {
    const row = await db
      .prepare(
        `SELECT id, username, password_hash, created_at, updated_at
         FROM admin_config
         WHERE id = 1
         LIMIT 1`,
      )
      .first<AdminConfigRecord>();

    if (!row || !row.username || !row.password_hash) {
      return null;
    }

    return row;
  } catch {
    return null;
  }
}

export async function saveAdminConfigIfEmpty(
  db: D1Database,
  username: string,
  passwordHash: string,
): Promise<"created" | "exists" | "unavailable"> {
  try {
    const result = await db
      .prepare(
        `INSERT INTO admin_config (id, username, password_hash)
         VALUES (1, ?, ?)
         ON CONFLICT (id) DO NOTHING`,
      )
      .bind(username, passwordHash)
      .run();

    if ((result.meta?.changes ?? 0) > 0) {
      return "created";
    }

    const existing = await getAdminConfig(db);
    return existing ? "exists" : "unavailable";
  } catch {
    return "unavailable";
  }
}
