// Cloudflare D1 queries for servers, groups, OAuth state, tools cache & logs

import type {
  AdminConfigRecord,
  AuthType,
  CachedToolSchema,
  ExecutionLogInput,
  ExecutionLogRecord,
  GatewaySettingRecord,
  McpGroupRecord,
  McpGroupSummary,
  McpServerPublicInfo,
  McpServerRecord,
  OAuthStateRecord,
  OAuthStatus,
  TransportType,
} from "../types";
import { generateShortId } from "../utils/crypto";

export const DEFAULT_GROUP_NAME = "General";
export const MASTER_AI_INSTRUCTION_KEY = "master_ai_instruction";
export const SHORT_ID_REGEX = /^[A-Za-z0-9]{5}$/;
export const MAX_AI_INSTRUCTION_LENGTH = 2000;
export const MAX_MASTER_INSTRUCTION_LENGTH = 10000;
const GROUP_NAME_REGEX = /^[a-zA-Z0-9 _.-]{1,40}$/;

interface McpServerListRow {
  id: number;
  alias: string;
  short_id?: string | null;
  group_name?: string;
  description?: string;
  ai_instruction?: string;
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

export function normalizeShortId(raw: string): string {
  return raw.trim().toUpperCase();
}

function isMissingSchemaUpgradeError(error: unknown): boolean {
  const msg = error instanceof Error ? error.message : String(error);
  return /no such column:\s*(short_id|ai_instruction)|has no column named\s+(short_id|ai_instruction)|no such table:\s*(mcp_groups|gateway_settings)/i.test(
    msg,
  );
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

export async function allocateUniqueShortId(
  db: D1Database,
  excludeSet?: Set<string>,
): Promise<string> {
  for (let attempt = 0; attempt < 12; attempt++) {
    const candidate = generateShortId(5);
    if (excludeSet?.has(candidate)) {
      continue;
    }
    try {
      const conflict = await db
        .prepare(
          `SELECT 1 AS found FROM mcp_servers WHERE UPPER(short_id) = UPPER(?) LIMIT 1`,
        )
        .bind(candidate)
        .first<{ found: number }>();
      if (!conflict) {
        excludeSet?.add(candidate);
        return candidate;
      }
      excludeSet?.add(candidate);
    } catch (error) {
      if (isMissingSchemaUpgradeError(error)) {
        excludeSet?.add(candidate);
        return candidate;
      }
      throw error;
    }
  }

  throw new Error(
    "Unable to allocate a unique 5-character MCP server ID after multiple attempts.",
  );
}

export interface UpsertMcpServerParams {
  alias: string;
  url: string;
  transportType: TransportType;
  encryptedAuth: string | null;
  toolsCache: CachedToolSchema[];
  groupName?: string;
  description?: string;
  aiInstruction?: string;
  shortId?: string | null;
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
    params.aiInstruction !== undefined ||
    params.shortId !== undefined ||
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
  const hasAiIdentityFields =
    params.shortId !== undefined || params.aiInstruction !== undefined;

  if (hasAiIdentityFields) {
    const shortId =
      params.shortId && params.shortId.trim().length > 0
        ? normalizeShortId(params.shortId)
        : null;
    const aiInstruction = (params.aiInstruction ?? "")
      .trim()
      .slice(0, MAX_AI_INSTRUCTION_LENGTH);

    try {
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
            short_id,
            ai_instruction,
            status,
            created_at,
            updated_at
          )
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active', datetime('now'), datetime('now'))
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
            short_id = COALESCE(NULLIF(mcp_servers.short_id, ''), excluded.short_id),
            ai_instruction = excluded.ai_instruction,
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
          shortId,
          aiInstruction,
        )
        .run();
      return;
    } catch (error) {
      if (!isMissingSchemaUpgradeError(error)) {
        throw error;
      }
      // Fall through cleanly to legacy 11-column upsert on un-migrated D1
    }
  }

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
  shortId?: string | null;
  groupName?: string;
  description?: string;
  aiInstruction?: string;
  url?: string;
  transportType?: TransportType;
  authType?: AuthType;
  encryptedAuth?: string | null;
  encryptedOAuthConfig?: string | null;
  encryptedOAuthTokens?: string | null;
  oauthExpiresAt?: string | null;
  toolsCache?: CachedToolSchema[];
}

function buildUpdateAssignments(
  patch: UpdateMcpServerMetaPatch,
  includeAiIdentityCols: boolean,
): { assignments: string[]; bindings: unknown[] } {
  const assignments: string[] = [];
  const bindings: unknown[] = [];

  if (patch.newAlias !== undefined) {
    assignments.push("alias = ?");
    bindings.push(patch.newAlias);
  }
  if (includeAiIdentityCols && patch.shortId !== undefined) {
    assignments.push("short_id = ?");
    bindings.push(
      patch.shortId && patch.shortId.trim().length > 0
        ? normalizeShortId(patch.shortId)
        : null,
    );
  }
  if (patch.groupName !== undefined) {
    assignments.push("group_name = ?");
    bindings.push(normalizeGroupName(patch.groupName));
  }
  if (patch.description !== undefined) {
    assignments.push("description = ?");
    bindings.push(patch.description.trim().slice(0, 500));
  }
  if (includeAiIdentityCols && patch.aiInstruction !== undefined) {
    assignments.push("ai_instruction = ?");
    bindings.push(patch.aiInstruction.trim().slice(0, MAX_AI_INSTRUCTION_LENGTH));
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

  return { assignments, bindings };
}

export async function updateMcpServerMeta(
  db: D1Database,
  alias: string,
  patch: UpdateMcpServerMetaPatch,
): Promise<boolean> {
  const { assignments, bindings } = buildUpdateAssignments(patch, true);
  if (assignments.length === 0) {
    return false;
  }

  try {
    const result = await db
      .prepare(
        `UPDATE mcp_servers SET ${[...assignments, "updated_at = datetime('now')"].join(", ")} WHERE alias = ? AND status = 'active'`,
      )
      .bind(...bindings, alias)
      .run();

    return (result.meta?.changes ?? 0) > 0;
  } catch (error) {
    if (
      !isMissingSchemaUpgradeError(error) ||
      (patch.shortId === undefined && patch.aiInstruction === undefined)
    ) {
      throw error;
    }

    const legacy = buildUpdateAssignments(patch, false);
    if (legacy.assignments.length === 0) {
      return false;
    }
    const fallbackResult = await db
      .prepare(
        `UPDATE mcp_servers SET ${[...legacy.assignments, "updated_at = datetime('now')"].join(", ")} WHERE alias = ? AND status = 'active'`,
      )
      .bind(...legacy.bindings, alias)
      .run();

    return (fallbackResult.meta?.changes ?? 0) > 0;
  }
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

export async function resolveMcpServerByIdentifier(
  db: D1Database,
  identifier: string,
): Promise<McpServerRecord | null> {
  const trimmed = identifier.trim();
  if (!trimmed) {
    return null;
  }

  const byAlias = await getMcpServerByAlias(db, trimmed);
  if (byAlias) {
    return byAlias;
  }

  if (!SHORT_ID_REGEX.test(trimmed)) {
    return null;
  }

  try {
    const byShortId = await db
      .prepare(
        `SELECT * FROM mcp_servers WHERE UPPER(short_id) = UPPER(?) AND status = 'active' LIMIT 1`,
      )
      .bind(normalizeShortId(trimmed))
      .first<McpServerRecord>();
    return byShortId ?? null;
  } catch (error) {
    if (isMissingSchemaUpgradeError(error)) {
      return null;
    }
    throw error;
  }
}

export async function listMcpServers(
  db: D1Database,
  filter?: { group?: string },
): Promise<McpServerPublicInfo[]> {
  const trimmedGroup = filter?.group?.trim();
  const extendedSelect = `SELECT
        id,
        alias,
        short_id,
        group_name,
        description,
        ai_instruction,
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
  const legacySelect = `SELECT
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

  const queryRows = async (selectSql: string) =>
    trimmedGroup && trimmedGroup.length > 0
      ? db
          .prepare(
            `${selectSql}
             WHERE status = 'active' AND group_name = ?
             ORDER BY alias ASC`,
          )
          .bind(normalizeGroupName(trimmedGroup))
          .all<McpServerListRow>()
      : db
          .prepare(
            `${selectSql}
             WHERE status = 'active'
             ORDER BY alias ASC`,
          )
          .all<McpServerListRow>();

  let hasExtendedCols = true;
  let result: D1Result<McpServerListRow>;
  try {
    result = await queryRows(extendedSelect);
  } catch (error) {
    if (!isMissingSchemaUpgradeError(error)) {
      throw error;
    }
    hasExtendedCols = false;
    result = await queryRows(legacySelect);
  }

  const rows = result.results ?? [];
  const usedShortIds = new Set<string>();
  for (const row of rows) {
    if (typeof row.short_id === "string" && row.short_id.trim().length > 0) {
      usedShortIds.add(normalizeShortId(row.short_id));
    }
  }

  const publicServers: McpServerPublicInfo[] = [];
  for (const row of rows) {
    let resolvedShortId =
      typeof row.short_id === "string" ? normalizeShortId(row.short_id) : "";

    if (
      hasExtendedCols &&
      !resolvedShortId &&
      (row.short_id === null || row.short_id === "")
    ) {
      try {
        const allocated = await allocateUniqueShortId(db, usedShortIds);
        await db
          .prepare(
            `UPDATE mcp_servers SET short_id = ? WHERE alias = ? AND (short_id IS NULL OR short_id = '')`,
          )
          .bind(allocated, row.alias)
          .run();
        resolvedShortId = allocated;
      } catch {
        // Best-effort lazy backfill: never fail server listing
      }
    }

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

    publicServers.push({
      id: row.id,
      alias: row.alias,
      short_id: resolvedShortId,
      group_name: row.group_name ?? DEFAULT_GROUP_NAME,
      description: row.description ?? "",
      ai_instruction: row.ai_instruction ?? "",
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
    });
  }

  return publicServers;
}

export async function listGroups(db: D1Database): Promise<McpGroupSummary[]> {
  const countsResult = await db
    .prepare(
      `SELECT group_name AS name, COUNT(*) AS count
       FROM mcp_servers
       WHERE status = 'active'
       GROUP BY group_name
       ORDER BY group_name ASC`,
    )
    .all<{ name: string; count: number }>();

  const merged = new Map<string, McpGroupSummary>();
  for (const row of countsResult.results ?? []) {
    const name = row.name || DEFAULT_GROUP_NAME;
    merged.set(name, {
      name,
      count: Number(row.count ?? 0),
    });
  }

  try {
    const metaResult = await db
      .prepare(
        `SELECT name, description, ai_instruction
         FROM mcp_groups
         ORDER BY name ASC`,
      )
      .all<{ name: string; description: string; ai_instruction: string }>();

    for (const meta of metaResult.results ?? []) {
      const name = meta.name || DEFAULT_GROUP_NAME;
      const existing = merged.get(name);
      merged.set(name, {
        name,
        count: existing?.count ?? 0,
        ...(meta.description ? { description: meta.description } : {}),
        ...(meta.ai_instruction ? { ai_instruction: meta.ai_instruction } : {}),
      });
    }
  } catch (error) {
    if (!isMissingSchemaUpgradeError(error)) {
      throw error;
    }
  }

  return Array.from(merged.values()).sort((a, b) =>
    a.name.localeCompare(b.name),
  );
}

export async function getMcpGroup(
  db: D1Database,
  name: string,
): Promise<McpGroupRecord | null> {
  const normalized = normalizeGroupName(name);
  try {
    const row = await db
      .prepare(
        `SELECT name, description, ai_instruction, created_at, updated_at
         FROM mcp_groups
         WHERE name = ?
         LIMIT 1`,
      )
      .bind(normalized)
      .first<McpGroupRecord>();
    return row ?? null;
  } catch (error) {
    if (isMissingSchemaUpgradeError(error)) {
      return null;
    }
    throw error;
  }
}

export interface UpsertMcpGroupParams {
  name: string;
  newName?: string;
  description?: string;
  aiInstruction?: string;
}

export async function upsertMcpGroup(
  db: D1Database,
  params: UpsertMcpGroupParams,
): Promise<McpGroupRecord> {
  const targetName = normalizeGroupName(params.name);
  const nextName =
    params.newName !== undefined
      ? normalizeGroupName(params.newName)
      : targetName;
  const existingSource = await getMcpGroup(db, targetName);
  const description = (
    params.description !== undefined
      ? params.description
      : existingSource?.description ?? ""
  )
    .trim()
    .slice(0, 500);
  const aiInstruction = (
    params.aiInstruction !== undefined
      ? params.aiInstruction
      : existingSource?.ai_instruction ?? ""
  )
    .trim()
    .slice(0, MAX_AI_INSTRUCTION_LENGTH);

  try {
    if (nextName !== targetName) {
      const existingConflict = await getMcpGroup(db, nextName);
      if (existingConflict) {
        throw new Error(`Group '${nextName}' already exists.`);
      }

      if (existingSource) {
        await db
          .prepare(
            `UPDATE mcp_groups
             SET name = ?, description = ?, ai_instruction = ?, updated_at = datetime('now')
             WHERE name = ?`,
          )
          .bind(nextName, description, aiInstruction, targetName)
          .run();
      } else {
        await db
          .prepare(
            `INSERT INTO mcp_groups (name, description, ai_instruction, created_at, updated_at)
             VALUES (?, ?, ?, datetime('now'), datetime('now'))`,
          )
          .bind(nextName, description, aiInstruction)
          .run();
      }

      await db
        .prepare(
          `UPDATE mcp_servers SET group_name = ?, updated_at = datetime('now') WHERE group_name = ? AND status = 'active'`,
        )
        .bind(nextName, targetName)
        .run();
    } else {
      await db
        .prepare(
          `INSERT INTO mcp_groups (name, description, ai_instruction, created_at, updated_at)
           VALUES (?, ?, ?, datetime('now'), datetime('now'))
           ON CONFLICT(name) DO UPDATE SET
             description = excluded.description,
             ai_instruction = excluded.ai_instruction,
             updated_at = datetime('now')`,
        )
        .bind(targetName, description, aiInstruction)
        .run();
    }

    const saved = await getMcpGroup(db, nextName);
    if (saved) {
      return saved;
    }
  } catch (error) {
    if (isMissingSchemaUpgradeError(error)) {
      throw new Error(
        "D1 schema migration is pending for mcp_groups. Trigger a Cloudflare Pages rebuild/setup or apply schema.sql.",
      );
    }
    throw error;
  }

  return {
    name: nextName,
    description,
    ai_instruction: aiInstruction,
    created_at: new Date().toISOString().replace("T", " ").slice(0, 19),
    updated_at: new Date().toISOString().replace("T", " ").slice(0, 19),
  };
}

export async function deleteMcpGroup(
  db: D1Database,
  name: string,
): Promise<{ deleted: boolean; reassignedCount: number }> {
  const normalized = normalizeGroupName(name);
  if (normalized === DEFAULT_GROUP_NAME) {
    throw new Error("The default 'General' group cannot be deleted.");
  }

  const reassignRes = await db
    .prepare(
      `UPDATE mcp_servers SET group_name = ?, updated_at = datetime('now') WHERE group_name = ? AND status = 'active'`,
    )
    .bind(DEFAULT_GROUP_NAME, normalized)
    .run();
  const reassignedCount = Number(reassignRes.meta?.changes ?? 0);

  let deleted = false;
  try {
    const delRes = await db
      .prepare(`DELETE FROM mcp_groups WHERE name = ?`)
      .bind(normalized)
      .run();
    deleted = (delRes.meta?.changes ?? 0) > 0;
  } catch (error) {
    if (isMissingSchemaUpgradeError(error)) {
      throw new Error(
        "D1 schema migration is pending for mcp_groups. Trigger a Cloudflare Pages rebuild/setup or apply schema.sql.",
      );
    }
    throw error;
  }

  return { deleted: deleted || reassignedCount > 0, reassignedCount };
}

export async function getGatewaySetting(
  db: D1Database,
  key: string,
): Promise<GatewaySettingRecord | null> {
  try {
    const row = await db
      .prepare(
        `SELECT key, value, updated_at
         FROM gateway_settings
         WHERE key = ?
         LIMIT 1`,
      )
      .bind(key)
      .first<GatewaySettingRecord>();
    return row ?? null;
  } catch (error) {
    if (isMissingSchemaUpgradeError(error)) {
      return null;
    }
    throw error;
  }
}

export async function setGatewaySetting(
  db: D1Database,
  key: string,
  value: string,
): Promise<GatewaySettingRecord> {
  const safeValue = value.trim().slice(0, MAX_MASTER_INSTRUCTION_LENGTH);
  try {
    await db
      .prepare(
        `INSERT INTO gateway_settings (key, value, updated_at)
         VALUES (?, ?, datetime('now'))
         ON CONFLICT(key) DO UPDATE SET
           value = excluded.value,
           updated_at = datetime('now')`,
      )
      .bind(key, safeValue)
      .run();

    const saved = await getGatewaySetting(db, key);
    if (saved) {
      return saved;
    }
  } catch (error) {
    if (isMissingSchemaUpgradeError(error)) {
      throw new Error(
        "D1 schema migration is pending for gateway_settings. Trigger a Cloudflare Pages rebuild/setup or apply schema.sql.",
      );
    }
    throw error;
  }

  return {
    key,
    value: safeValue,
    updated_at: new Date().toISOString().replace("T", " ").slice(0, 19),
  };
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
