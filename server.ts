// Node.js runtime entrypoint for mcp-nexus using @hono/node-server and in-memory D1/R2 mocks (with optional local JSON snapshot persistence)

import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";
import { serve } from "@hono/node-server";
import app from "./src/index";
import type {
  AdminConfigRecord,
  AuthType,
  Env,
  ExecutionLogRecord,
  GatewaySettingRecord,
  McpGroupRecord,
  McpServerRecord,
  OAuthStateRecord,
} from "./src/types";

function formatSqlTimestamp(date: Date = new Date()): string {
  return date.toISOString().replace("T", " ").slice(0, 19);
}

interface StoredR2Entry {
  value: string;
  size: number;
  httpMetadata?: Record<string, unknown>;
  customMetadata?: Record<string, string>;
}

export interface LocalSnapshotState {
  version: 1;
  nextServerId: number;
  nextLogId: number;
  servers: McpServerRecord[];
  logs: ExecutionLogRecord[];
  r2: Array<[string, StoredR2Entry]>;
  adminConfig?: AdminConfigRecord | null;
  groups?: McpGroupRecord[];
  settings?: GatewaySettingRecord[];
}

export interface PersistenceCoordinator {
  initialState: LocalSnapshotState | null;
  scheduleSave: (snapshot: () => LocalSnapshotState) => void;
  flush: () => Promise<void>;
}

export async function initPersistence(
  dataFilePath: string | undefined,
): Promise<PersistenceCoordinator> {
  const trimmed = dataFilePath?.trim();
  if (!trimmed || trimmed === "none" || trimmed === ":memory:") {
    return {
      initialState: null,
      scheduleSave: () => {},
      flush: async () => {},
    };
  }

  const resolvedPath = path.resolve(process.cwd(), trimmed);
  let initialState: LocalSnapshotState | null = null;

  try {
    const raw = await readFile(resolvedPath, "utf8");
    const parsed = JSON.parse(raw) as Partial<LocalSnapshotState>;
    if (
      parsed &&
      parsed.version === 1 &&
      Array.isArray(parsed.servers) &&
      Array.isArray(parsed.logs) &&
      Array.isArray(parsed.r2)
    ) {
      const loadedAdminConfig =
        parsed.adminConfig &&
        typeof parsed.adminConfig === "object" &&
        typeof parsed.adminConfig.username === "string" &&
        typeof parsed.adminConfig.password_hash === "string"
          ? parsed.adminConfig
          : null;
      const loadedGroups = Array.isArray(parsed.groups)
        ? parsed.groups.filter(
            (g): g is McpGroupRecord =>
              Boolean(g) && typeof g === "object" && typeof g.name === "string",
          )
        : [];
      const loadedSettings = Array.isArray(parsed.settings)
        ? parsed.settings.filter(
            (s): s is GatewaySettingRecord =>
              Boolean(s) && typeof s === "object" && typeof s.key === "string",
          )
        : [];
      initialState = {
        version: 1,
        nextServerId:
          typeof parsed.nextServerId === "number" ? parsed.nextServerId : 1,
        nextLogId: typeof parsed.nextLogId === "number" ? parsed.nextLogId : 1,
        servers: parsed.servers,
        logs: parsed.logs,
        r2: parsed.r2,
        adminConfig: loadedAdminConfig,
        groups: loadedGroups,
        settings: loadedSettings,
      };
      console.log(
        `[mcp-nexus] Loaded ${initialState.servers.length} server(s) from ${resolvedPath}`,
      );
    }
  } catch (error) {
    const code = (error as NodeJS.ErrnoException | undefined)?.code;
    if (code !== "ENOENT") {
      console.warn(
        `[mcp-nexus] Could not load snapshot '${resolvedPath}'; starting with clean state.`,
      );
    }
  }

  let writeChain: Promise<void> = Promise.resolve();

  const scheduleSave = (buildSnapshot: () => LocalSnapshotState): void => {
    const payload = JSON.stringify(buildSnapshot());
    writeChain = writeChain
      .then(async () => {
        const dir = path.dirname(resolvedPath);
        await mkdir(dir, { recursive: true, mode: 0o700 });
        const tmpPath = `${resolvedPath}.${crypto.randomUUID()}.tmp`;
        await writeFile(tmpPath, payload, { encoding: "utf8", mode: 0o600 });
        await rename(tmpPath, resolvedPath);
      })
      .catch((err) => {
        console.warn(
          `[mcp-nexus] Snapshot save failed: ${err instanceof Error ? err.message : String(err)}`,
        );
      });
  };

  return { initialState, scheduleSave, flush: () => writeChain };
}

export function createInMemoryD1(
  initialState?: LocalSnapshotState | null,
  onMutate?: () => void,
): {
  db: D1Database;
  servers: Map<string, McpServerRecord>;
  logs: ExecutionLogRecord[];
  groups: Map<string, McpGroupRecord>;
  settings: Map<string, GatewaySettingRecord>;
  getNextServerId: () => number;
  getNextLogId: () => number;
  getAdminConfig: () => AdminConfigRecord | null;
} {
  const servers = new Map<string, McpServerRecord>();
  if (initialState) {
    for (const row of initialState.servers) {
      servers.set(row.alias, { ...row });
    }
  }
  const logs: ExecutionLogRecord[] = initialState
    ? initialState.logs.map((l) => ({ ...l }))
    : [];
  const groups = new Map<string, McpGroupRecord>();
  if (initialState?.groups) {
    for (const grp of initialState.groups) {
      groups.set(grp.name, { ...grp });
    }
  }
  const settings = new Map<string, GatewaySettingRecord>();
  if (initialState?.settings) {
    for (const item of initialState.settings) {
      settings.set(item.key, { ...item });
    }
  }
  const oauthStates = new Map<string, OAuthStateRecord>();
  let adminConfig: AdminConfigRecord | null = initialState?.adminConfig
    ? { ...initialState.adminConfig }
    : null;
  let nextServerId = initialState?.nextServerId ?? 1;
  let nextLogId = initialState?.nextLogId ?? 1;

  const db: D1Database = {
    prepare(sql: string): D1PreparedStatement {
      let bound: unknown[] = [];

      const statement: D1PreparedStatement = {
        bind(...values: unknown[]) {
          bound = values;
          return statement;
        },

        async run<T = unknown>(): Promise<D1Result<T>> {
          if (sql.includes("INSERT INTO mcp_servers")) {
            const now = formatSqlTimestamp();

            if (bound.length <= 5) {
              const [alias, url, transportType, encryptedAuth, toolsCache] =
                bound as [
                  string,
                  string,
                  McpServerRecord["transport_type"],
                  string | null,
                  string,
                ];
              const existing = servers.get(alias);
              servers.set(alias, {
                id: existing?.id ?? nextServerId++,
                alias,
                short_id: existing?.short_id ?? null,
                group_name: existing?.group_name ?? "General",
                description: existing?.description ?? "",
                ai_instruction: existing?.ai_instruction ?? "",
                url,
                transport_type: transportType,
                auth_type:
                  existing?.auth_type ?? (encryptedAuth ? "bearer" : "none"),
                encrypted_auth: encryptedAuth,
                encrypted_oauth_config: existing?.encrypted_oauth_config ?? null,
                encrypted_oauth_tokens: existing?.encrypted_oauth_tokens ?? null,
                oauth_expires_at: existing?.oauth_expires_at ?? null,
                tools_cache: toolsCache,
                status: "active",
                created_at: existing?.created_at ?? now,
                updated_at: now,
              });
            } else {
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
                maybeShortId,
                maybeAiInstruction,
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
                string | null | undefined,
                string | undefined,
              ];
              const existing = servers.get(alias);
              const resolvedShortId =
                existing?.short_id && existing.short_id.trim().length > 0
                  ? existing.short_id
                  : maybeShortId ?? null;
              const resolvedAiInstruction =
                bound.length >= 13
                  ? String(maybeAiInstruction ?? "")
                  : (existing?.ai_instruction ?? "");
              servers.set(alias, {
                id: existing?.id ?? nextServerId++,
                alias,
                short_id: resolvedShortId,
                group_name: groupName,
                description,
                ai_instruction: resolvedAiInstruction,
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
            }

            onMutate?.();
            return { success: true, meta: { changes: 1 } };
          }

          if (sql.includes("UPDATE mcp_servers")) {
            if (sql.includes("SET encrypted_oauth_tokens = ?")) {
              const [encryptedOAuthTokens, oauthExpiresAt, alias] = bound as [
                string | null,
                string | null,
                string,
              ];
              const existing = servers.get(alias);
              if (!existing || existing.status !== "active") {
                return { success: true, meta: { changes: 0 } };
              }
              existing.encrypted_oauth_tokens = encryptedOAuthTokens;
              existing.oauth_expires_at = oauthExpiresAt;
              existing.updated_at = formatSqlTimestamp();
              onMutate?.();
              return { success: true, meta: { changes: 1 } };
            }

            if (sql.includes("WHERE group_name = ?")) {
              const [nextGroup, oldGroup] = bound as [string, string];
              let changes = 0;
              const now = formatSqlTimestamp();
              for (const srv of servers.values()) {
                if (srv.status === "active" && (srv.group_name ?? "General") === oldGroup) {
                  srv.group_name = nextGroup;
                  srv.updated_at = now;
                  changes++;
                }
              }
              if (changes > 0) {
                onMutate?.();
              }
              return { success: true, meta: { changes } };
            }

            if (sql.includes("SET short_id = ? WHERE alias = ?")) {
              const [shortId, alias] = bound as [string, string];
              const existing = servers.get(alias);
              if (!existing || (existing.short_id && existing.short_id.trim().length > 0)) {
                return { success: true, meta: { changes: 0 } };
              }
              existing.short_id = shortId;
              onMutate?.();
              return { success: true, meta: { changes: 1 } };
            }

            const targetAlias = bound[bound.length - 1] as string;
            const existing = servers.get(targetAlias);
            if (!existing || existing.status !== "active") {
              return { success: true, meta: { changes: 0 } };
            }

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
                case "short_id":
                  updated.short_id = val ? String(val) : null;
                  break;
                case "group_name":
                  updated.group_name = String(val);
                  break;
                case "description":
                  updated.description = String(val);
                  break;
                case "ai_instruction":
                  updated.ai_instruction = String(val);
                  break;
                case "url":
                  updated.url = String(val);
                  break;
                case "transport_type":
                  updated.transport_type =
                    val as McpServerRecord["transport_type"];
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
                throw new Error(
                  `UNIQUE constraint failed: mcp_servers.alias '${updated.alias}' already exists.`,
                );
              }
              servers.delete(targetAlias);
            }
            servers.set(updated.alias, updated);
            onMutate?.();
            return { success: true, meta: { changes: 1 } };
          }

          if (sql.includes("DELETE FROM mcp_servers")) {
            const [alias] = bound as [string];
            const existed = servers.delete(alias);
            if (existed) {
              onMutate?.();
            }
            return { success: true, meta: { changes: existed ? 1 : 0 } };
          }

          if (sql.includes("INSERT INTO execution_logs")) {
            const [
              alias,
              tool_name,
              status,
              duration_ms,
              r2_output_key,
              error_message,
              agent_name,
            ] = bound;
            logs.push({
              id: nextLogId++,
              alias: String(alias),
              tool_name: String(tool_name),
              status: status === "error" ? "error" : "success",
              duration_ms:
                typeof duration_ms === "number" ? duration_ms : null,
              r2_output_key:
                typeof r2_output_key === "string" ? r2_output_key : null,
              error_message:
                typeof error_message === "string" ? error_message : null,
              agent_name:
                typeof agent_name === "string" ? agent_name : "",
              created_at: formatSqlTimestamp(),
            });
            if (logs.length > 500) {
              logs.splice(0, logs.length - 500);
            }
            onMutate?.();
            return { success: true, meta: { changes: 1 } };
          }

          if (sql.includes("INSERT INTO oauth_states")) {
            const [state, alias, code_verifier, redirect_uri, expires_at] =
              bound as [string, string, string, string, string];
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
            for (const [key, entry] of oauthStates.entries()) {
              if (entry.expires_at <= nowIso) {
                oauthStates.delete(key);
                changes++;
              }
            }
            return { success: true, meta: { changes } };
          }

          if (sql.includes("INSERT INTO mcp_groups")) {
            const [name, description, aiInstruction] = bound as [string, string, string];
            const now = formatSqlTimestamp();
            const existing = groups.get(name);
            groups.set(name, {
              name,
              description,
              ai_instruction: aiInstruction,
              created_at: existing?.created_at ?? now,
              updated_at: now,
            });
            onMutate?.();
            return { success: true, meta: { changes: 1 } };
          }

          if (sql.includes("UPDATE mcp_groups")) {
            const [nextName, description, aiInstruction, targetName] = bound as [
              string,
              string,
              string,
              string,
            ];
            const existing = groups.get(targetName);
            if (!existing) {
              return { success: true, meta: { changes: 0 } };
            }
            groups.delete(targetName);
            groups.set(nextName, {
              name: nextName,
              description,
              ai_instruction: aiInstruction,
              created_at: existing.created_at,
              updated_at: formatSqlTimestamp(),
            });
            onMutate?.();
            return { success: true, meta: { changes: 1 } };
          }

          if (sql.includes("DELETE FROM mcp_groups")) {
            const [name] = bound as [string];
            const existed = groups.delete(name);
            if (existed) {
              onMutate?.();
            }
            return { success: true, meta: { changes: existed ? 1 : 0 } };
          }

          if (sql.includes("INSERT INTO gateway_settings")) {
            const [key, value] = bound as [string, string];
            settings.set(key, {
              key,
              value,
              updated_at: formatSqlTimestamp(),
            });
            onMutate?.();
            return { success: true, meta: { changes: 1 } };
          }

          if (sql.includes("INSERT INTO admin_config")) {
            if (adminConfig !== null) {
              return { success: true, meta: { changes: 0 } };
            }
            const [username, password_hash] = bound as [string, string];
            const now = formatSqlTimestamp();
            adminConfig = {
              id: 1,
              username,
              password_hash,
              created_at: now,
              updated_at: now,
            };
            onMutate?.();
            return { success: true, meta: { changes: 1 } };
          }

          return { success: true, meta: { changes: 0 } };
        },

        async first<T = unknown>(): Promise<T | null> {
          if (sql.includes("FROM admin_config")) {
            return adminConfig as unknown as T | null;
          }

          if (sql.includes("FROM mcp_groups")) {
            const [name] = bound as [string];
            return (groups.get(name) ?? null) as unknown as T | null;
          }

          if (sql.includes("FROM gateway_settings")) {
            const [key] = bound as [string];
            return (settings.get(key) ?? null) as unknown as T | null;
          }

          if (sql.includes("FROM mcp_servers")) {
            if (sql.includes("UPPER(short_id) = UPPER(?)")) {
              const target = String(bound[0] ?? "").toUpperCase();
              for (const row of servers.values()) {
                if (row.short_id && row.short_id.toUpperCase() === target) {
                  if (sql.includes("SELECT 1 AS found")) {
                    return { found: 1 } as unknown as T;
                  }
                  if (row.status === "active") {
                    return row as unknown as T;
                  }
                }
              }
              return null;
            }
            const [alias] = bound as [string];
            const record = servers.get(alias);
            if (!record || record.status !== "active") {
              return null;
            }
            return record as unknown as T;
          }

          if (sql.includes("FROM oauth_states")) {
            const [state] = bound as [string];
            return (oauthStates.get(state) ?? null) as unknown as T | null;
          }

          return null;
        },

        async all<T = unknown>(): Promise<D1Result<T>> {
          if (sql.includes("FROM mcp_groups")) {
            const results = Array.from(groups.values())
              .sort((a, b) => a.name.localeCompare(b.name))
              .map((g) => ({
                name: g.name,
                description: g.description,
                ai_instruction: g.ai_instruction,
              }));
            return {
              results: results as unknown as T[],
              success: true,
              meta: { changes: 0 },
            };
          }

          if (sql.includes("GROUP BY group_name")) {
            const counts = new Map<string, number>();
            for (const row of servers.values()) {
              if (row.status !== "active") continue;
              const name = row.group_name ?? "General";
              counts.set(name, (counts.get(name) ?? 0) + 1);
            }
            const results = Array.from(counts.entries())
              .sort(([a], [b]) => a.localeCompare(b))
              .map(([name, count]) => ({ name, count }));
            return {
              results: results as unknown as T[],
              success: true,
              meta: { changes: 0 },
            };
          }

          if (sql.includes("FROM mcp_servers")) {
            const filterGroup = sql.includes("AND group_name = ?")
              ? (bound[0] as string)
              : undefined;
            const results = Array.from(servers.values())
              .filter(
                (row) =>
                  row.status === "active" &&
                  (filterGroup === undefined ||
                    (row.group_name ?? "General") === filterGroup),
              )
              .sort((a, b) => a.alias.localeCompare(b.alias))
              .map((row) => ({
                id: row.id,
                alias: row.alias,
                short_id: row.short_id ?? null,
                group_name: row.group_name ?? "General",
                description: row.description ?? "",
                ai_instruction: row.ai_instruction ?? "",
                url: row.url,
                transport_type: row.transport_type,
                auth_type:
                  row.auth_type ?? (row.encrypted_auth ? "bearer" : "none"),
                has_auth:
                  (row.encrypted_auth !== null && row.encrypted_auth !== "") ||
                  (row.encrypted_oauth_tokens !== null &&
                    row.encrypted_oauth_tokens !== "" &&
                    row.encrypted_oauth_tokens !== undefined)
                    ? 1
                    : 0,
                has_oauth_tokens:
                  row.encrypted_oauth_tokens !== null &&
                  row.encrypted_oauth_tokens !== "" &&
                  row.encrypted_oauth_tokens !== undefined
                    ? 1
                    : 0,
                oauth_expires_at: row.oauth_expires_at ?? null,
                tools_cache: row.tools_cache,
                status: row.status,
                created_at: row.created_at,
                updated_at: row.updated_at,
              }));
            return {
              results: results as unknown as T[],
              success: true,
              meta: { changes: 0 },
            };
          }

          if (sql.includes("FROM execution_logs")) {
            const hasAliasFilter = sql.includes("alias = ?");
            const hasAgentFilter = sql.includes("agent_name = ?");
            let bindIdx = 0;
            const aliasFilter = hasAliasFilter
              ? String(bound[bindIdx++])
              : undefined;
            const agentFilter = hasAgentFilter
              ? String(bound[bindIdx++])
              : undefined;
            const limit = Number(bound[bindIdx] ?? 50);
            const filtered = logs
              .filter(
                (entry) =>
                  (aliasFilter === undefined || entry.alias === aliasFilter) &&
                  (agentFilter === undefined ||
                    (entry.agent_name ?? "") === agentFilter),
              )
              .slice()
              .reverse()
              .slice(0, limit);
            return {
              results: filtered as unknown as T[],
              success: true,
              meta: { changes: 0 },
            };
          }

          return { results: [], success: true, meta: { changes: 0 } };
        },
      };

      return statement;
    },
  };

  return {
    db,
    servers,
    logs,
    groups,
    settings,
    getNextServerId: () => nextServerId,
    getNextLogId: () => nextLogId,
    getAdminConfig: () => (adminConfig ? { ...adminConfig } : null),
  };
}

export function createInMemoryR2(
  initialState?: LocalSnapshotState | null,
  onMutate?: () => void,
): {
  storage: R2Bucket;
  store: Map<string, StoredR2Entry>;
} {
  const store = new Map<string, StoredR2Entry>(initialState?.r2 ?? []);

  const storage: R2Bucket = {
    async put(key, value, options) {
      let textValue = "";
      if (typeof value === "string") {
        textValue = value;
      } else if (value instanceof ArrayBuffer) {
        textValue = new TextDecoder().decode(value);
      } else if (ArrayBuffer.isView(value)) {
        textValue = new TextDecoder().decode(
          new Uint8Array(value.buffer, value.byteOffset, value.byteLength),
        );
      } else if (value !== null) {
        textValue = String(value);
      }

      store.set(key, {
        value: textValue,
        size: new TextEncoder().encode(textValue).byteLength,
        httpMetadata: options?.httpMetadata,
        customMetadata: options?.customMetadata,
      });
      onMutate?.();
    },

    async get(key) {
      const entry = store.get(key);
      if (!entry) {
        return null;
      }
      return {
        size: entry.size,
        body: {
          cancel: async () => undefined,
        },
        text: async () => entry.value,
      };
    },
  };

  return { storage, store };
}

export async function buildNodeEnv(): Promise<Env & { flushPersistence?: () => Promise<void> }> {
  const configuredSlug = process.env.SECRET_SLUG?.trim();
  const configuredKey = process.env.ENCRYPTION_KEY?.trim();
  const configuredAdminUser = process.env.ADMIN_USERNAME?.trim();
  const configuredAdminPassword = process.env.ADMIN_PASSWORD?.trim();
  const dataFile = process.env.MCP_NEXUS_DATA_FILE;

  const secretSlug =
    configuredSlug && configuredSlug.length > 0
      ? configuredSlug
      : "mcp-nexus-dev-secret";
  const encryptionKey =
    configuredKey && configuredKey.length > 0
      ? configuredKey
      : crypto.randomUUID();

  if (!configuredSlug) {
    console.warn(
      "[mcp-nexus] SECRET_SLUG not set; using development slug 'mcp-nexus-dev-secret'.",
    );
  }
  if (!configuredKey) {
    console.warn(
      "[mcp-nexus] ENCRYPTION_KEY not set; using an ephemeral session encryption key.",
    );
    if (dataFile && dataFile.trim() && dataFile.trim() !== "none" && dataFile.trim() !== ":memory:") {
      console.warn(
        "[mcp-nexus] MCP_NEXUS_DATA_FILE is enabled without a static ENCRYPTION_KEY; previously encrypted credentials cannot be decrypted after restart unless ENCRYPTION_KEY is set.",
      );
    }
  }
  if (!configuredAdminPassword) {
    console.warn(
      "[mcp-nexus] ADMIN_PASSWORD not set; first-run admin setup (/api/admin/setup) is enabled for this session.",
    );
  }

  const persistence = await initPersistence(dataFile);
  let d1Ref: ReturnType<typeof createInMemoryD1>;
  let r2Ref: ReturnType<typeof createInMemoryR2>;

  const triggerSave = () => {
    persistence.scheduleSave(() => ({
      version: 1,
      nextServerId: d1Ref.getNextServerId(),
      nextLogId: d1Ref.getNextLogId(),
      servers: Array.from(d1Ref.servers.values()),
      logs: d1Ref.logs,
      r2: Array.from(r2Ref.store.entries()),
      adminConfig: d1Ref.getAdminConfig(),
      groups: Array.from(d1Ref.groups.values()),
      settings: Array.from(d1Ref.settings.values()),
    }));
  };

  d1Ref = createInMemoryD1(persistence.initialState, triggerSave);
  r2Ref = createInMemoryR2(persistence.initialState, triggerSave);

  return {
    DB: d1Ref.db,
    STORAGE: r2Ref.storage,
    SECRET_SLUG: secretSlug,
    ENCRYPTION_KEY: encryptionKey,
    ADMIN_USERNAME: configuredAdminUser || "admin",
    ADMIN_PASSWORD: configuredAdminPassword || undefined,
    ALLOW_ADMIN_SETUP: configuredAdminPassword ? undefined : "true",
    flushPersistence: persistence.flush,
  };
}

async function start(): Promise<void> {
  const port = Number.parseInt(process.env.PORT ?? "3000", 10) || 3000;
  const hostname = "0.0.0.0";
  const nodeEnv = await buildNodeEnv();

  serve(
    {
      fetch: (request) => app.fetch(request, nodeEnv),
      port,
      hostname,
    },
    (info) => {
      console.log(
        `mcp-nexus listening on http://${hostname}:${info.port} (health: /health)`,
      );
    },
  );
}

if (!process.env.VITEST) {
  void start();
}
