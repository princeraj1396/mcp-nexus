// Master MCP Server & meta-tools definition

import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { discoverRemoteMcp, executeRemoteTool } from "./proxy/client";
import { resolveServerAuthHeader } from "./proxy/oauth";
import { validateRemoteMcpUrl } from "./proxy/transport";
import {
  deleteMcpServer,
  getMcpServerByAlias,
  listMcpServers,
  logToolExecution,
  normalizeGroupName,
  updateMcpServerMeta,
  upsertMcpServer,
  type UpdateMcpServerMetaPatch,
} from "./storage/d1";
import {
  LARGE_OUTPUT_THRESHOLD,
  offloadLargeOutputIfNeeded,
  readR2Output,
} from "./storage/r2";
import {
  APP_VERSION,
  type AuthType,
  type Env,
  type McpAgentContext,
  type McpServerPublicInfo,
  type McpServerRecord,
} from "./types";
import { encryptSecret, redactSensitiveText } from "./utils/crypto";

const ALIAS_REGEX = /^[a-zA-Z0-9_-]+$/;
const ALIAS_ERROR_MSG =
  "Alias may only contain letters, numbers, underscores, and hyphens.";

function getErrorMessage(error: unknown): string {
  if (error instanceof Error) {
    return error.message;
  }
  return String(error);
}

function getSafeErrorMessage(
  error: unknown,
  secrets?: ReadonlyArray<string | undefined | null>,
): string {
  return redactSensitiveText(getErrorMessage(error), secrets);
}

function requireEncryptionKey(env: Env): string {
  if (!env.ENCRYPTION_KEY || env.ENCRYPTION_KEY.trim().length === 0) {
    throw new Error(
      "Server misconfigured: ENCRYPTION_KEY is not set in Worker environment.",
    );
  }
  return env.ENCRYPTION_KEY;
}

function requireDbBinding(env: Env): D1Database {
  if (!env?.DB) {
    throw new Error(
      "D1 database binding (DB) is not available yet. If this is your first Cloudflare Pages deployment, trigger a Retry deployment so auto-provisioned bindings attach.",
    );
  }
  return env.DB;
}

function requireStorageBinding(env: Env): R2Bucket {
  if (!env?.STORAGE) {
    throw new Error(
      "R2 storage binding (STORAGE) is not available yet. If this is your first Cloudflare Pages deployment, trigger a Retry deployment so auto-provisioned bindings attach.",
    );
  }
  return env.STORAGE;
}

function formatServerSection(
  srv: McpServerPublicInfo,
  showSchemas: boolean,
): string {
  const toolEntries =
    srv.tools.length > 0
      ? srv.tools
          .map((tool) =>
            showSchemas
              ? [
                  `  - ${tool.name}${tool.description ? `: ${tool.description}` : ""}`,
                  `    inputSchema: ${JSON.stringify(tool.inputSchema)}`,
                ].join("\n")
              : `  - ${tool.name}${tool.description ? `: ${tool.description}` : ""}`,
          )
          .join("\n")
      : "  (No cached tools)";

  const authModeLabel =
    srv.auth_type === "oauth2"
      ? `oauth2 (${srv.oauth_status})`
      : srv.auth_type;

  const lines = [
    `### ${srv.alias}`,
    `- Group: ${srv.group_name}`,
    ...(srv.description ? [`- Description: ${srv.description}`] : []),
    `- URL: ${srv.url}`,
    `- Transport: ${srv.transport_type}`,
    `- Auth Mode: ${authModeLabel}`,
    `- Auth Configured: ${srv.has_auth ? "yes" : "no"}`,
    `- Updated At: ${srv.updated_at}`,
    `- Tools (${srv.tools.length}):`,
    toolEntries,
  ];

  return lines.join("\n");
}

function sanitizeAgentName(raw?: string): string {
  if (!raw) {
    return "";
  }
  return raw
    .trim()
    .replace(/[^a-zA-Z0-9 _.-]/g, "_")
    .replace(/\s+/g, " ")
    .slice(0, 64);
}

function normalizeAllowedGroups(groups?: string[]): Set<string> | null {
  if (!groups || groups.length === 0) {
    return null;
  }
  const normalized = groups
    .map((group) => group.trim().replace(/\s+/g, " ").toLowerCase())
    .filter((group) => group.length > 0);
  return normalized.length > 0 ? new Set(normalized) : null;
}

function isGroupAllowed(
  groupName: string | undefined,
  allowedGroups: Set<string> | null,
): boolean {
  if (!allowedGroups) {
    return true;
  }
  const normalized = (groupName ?? "General")
    .trim()
    .replace(/\s+/g, " ")
    .toLowerCase();
  return allowedGroups.has(normalized);
}

function isUnauthorizedRemoteCallError(error: unknown): boolean {
  return /\b401\b|unauthorized|invalid_token/i.test(getErrorMessage(error));
}

function readOnlyErrorResponse(toolName: string) {
  return {
    isError: true,
    content: [
      {
        type: "text" as const,
        text: `Read-only agent mode: mutating meta-tool '${toolName}' is disabled for this connection.`,
      },
    ],
  };
}

export function createMasterMcpServer(
  env: Env,
  context?: McpAgentContext,
): McpServer {
  const normalizedAgentName = sanitizeAgentName(context?.agentName);
  const isReadOnly = context?.readOnly === true;
  const allowedGroupSet = normalizeAllowedGroups(context?.allowedGroups);

  const server = new McpServer({
    name: "mcp-nexus",
    version: APP_VERSION,
  });

  // 1) connect_mcp
  server.registerTool(
    "connect_mcp",
    {
      description:
        "Connect or update a remote MCP server by alias and URL. Auto-detects Streamable HTTP or SSE transport, supports group organization and descriptions, encrypts authHeader at rest, preserves existing Bearer or OAuth 2.0 credentials on reconnect unless clearAuth is true, and caches discovered tool schemas in D1.",
      inputSchema: {
        alias: z
          .string()
          .min(1)
          .max(64)
          .regex(ALIAS_REGEX, ALIAS_ERROR_MSG)
          .describe(
            'Short unique identifier for the remote MCP (e.g. "github", "notion", "stripe")',
          ),
        url: z
          .string()
          .url()
          .describe("Remote MCP server endpoint URL (http:// or https://)"),
        authHeader: z
          .string()
          .optional()
          .describe(
            'Optional full Authorization header value (e.g. "Bearer sk-...")',
          ),
        transport: z
          .enum(["auto", "streamable-http", "sse"])
          .optional()
          .default("auto")
          .describe(
            'Preferred transport ("auto" probes Streamable HTTP then falls back to SSE)',
          ),
        clearAuth: z
          .boolean()
          .optional()
          .default(false)
          .describe(
            "Set to true to explicitly remove stored authentication credentials when updating an existing alias",
          ),
        group: z
          .string()
          .max(40)
          .optional()
          .describe(
            'Optional group name for organizing servers (e.g. "Work", "DevTools"; defaults to "General")',
          ),
        description: z
          .string()
          .max(500)
          .optional()
          .describe("Optional short description of what this remote MCP provides"),
        authType: z
          .enum(["none", "bearer", "oauth2"])
          .optional()
          .describe(
            'Optional authentication mode ("none", "bearer", or "oauth2"). Inferred automatically when omitted.',
          ),
      },
    },
    async ({
      alias,
      url,
      authHeader,
      transport,
      clearAuth,
      group,
      description,
      authType,
    }) => {
      if (isReadOnly) {
        return readOnlyErrorResponse("connect_mcp");
      }

      const trimmedAuth = authHeader?.trim();
      const hasNewAuth = Boolean(trimmedAuth && trimmedAuth.length > 0);
      let effectiveAuth: string | undefined;
      const secretsToRedact: Array<string | undefined | null> = [
        env.SECRET_SLUG,
        env.ENCRYPTION_KEY,
        trimmedAuth,
      ];

      try {
        const db = requireDbBinding(env);
        const normalizedGroup =
          group !== undefined ? normalizeGroupName(group) : undefined;
        const normalizedDescription =
          description !== undefined ? description.trim().slice(0, 500) : undefined;

        if (clearAuth && hasNewAuth) {
          throw new Error(
            "Cannot provide both authHeader and clearAuth=true at the same time.",
          );
        }

        const existing = await getMcpServerByAlias(db, alias);

        let encryptionKey: string | null = null;
        let encryptedAuth: string | null = null;
        let preservedOAuthConfig: string | null | undefined;
        let preservedOAuthTokens: string | null | undefined;
        let preservedOAuthExpiresAt: string | null | undefined;
        let resolvedAuthType: AuthType = "none";
        let authStatusLabel = "no";

        if (hasNewAuth && trimmedAuth) {
          if (authType === "none") {
            throw new Error(
              "Cannot provide authHeader when authType is 'none'.",
            );
          }
          if (authType === "oauth2") {
            throw new Error(
              "authType 'oauth2' cannot use a static authHeader. Use authType 'bearer', or configure OAuth 2.0 in the Control Panel (/admin).",
            );
          }

          encryptionKey = requireEncryptionKey(env);
          effectiveAuth = trimmedAuth;
          encryptedAuth = await encryptSecret(trimmedAuth, encryptionKey);
          resolvedAuthType = "bearer";
          authStatusLabel = "yes (encrypted at rest)";
          if (existing?.auth_type === "oauth2") {
            preservedOAuthConfig = null;
            preservedOAuthTokens = null;
            preservedOAuthExpiresAt = null;
          }
        } else if (clearAuth) {
          effectiveAuth = undefined;
          encryptedAuth = null;
          resolvedAuthType = "none";
          authStatusLabel = "no";
          if (existing?.auth_type === "oauth2") {
            preservedOAuthConfig = null;
            preservedOAuthTokens = null;
            preservedOAuthExpiresAt = null;
          }
        } else if (existing) {
          const effectiveRecord: McpServerRecord =
            existing.auth_type === undefined && existing.encrypted_auth
              ? { ...existing, auth_type: "bearer" }
              : existing;

          if (
            authType === "none" &&
            (existing.encrypted_auth || existing.auth_type === "oauth2")
          ) {
            throw new Error(
              `MCP '${alias}' has stored credentials; set clearAuth=true to switch authType to 'none'.`,
            );
          }

          if (
            authType === "oauth2" &&
            effectiveRecord.auth_type !== "oauth2"
          ) {
            throw new Error(
              `OAuth 2.0 configuration is missing for '${alias}'. Configure OAuth 2.0 client settings in the Control Panel (/admin).`,
            );
          }

          const resolved = await resolveServerAuthHeader({
            db: env.DB,
            record: effectiveRecord,
            encryptionKey: env.ENCRYPTION_KEY,
          });
          effectiveAuth = resolved.authHeader;
          secretsToRedact.push(...resolved.secretsToRedact);

          if (effectiveRecord.auth_type === "oauth2") {
            const refreshedRecord = await getMcpServerByAlias(env.DB, alias);
            resolvedAuthType = "oauth2";
            encryptedAuth = existing.encrypted_auth;
            preservedOAuthConfig =
              refreshedRecord?.encrypted_oauth_config ??
              existing.encrypted_oauth_config ??
              null;
            preservedOAuthTokens =
              refreshedRecord?.encrypted_oauth_tokens ??
              existing.encrypted_oauth_tokens ??
              null;
            preservedOAuthExpiresAt =
              refreshedRecord?.oauth_expires_at ??
              existing.oauth_expires_at ??
              null;
            authStatusLabel = "yes (oauth2 preserved/refreshed)";
          } else if (existing.encrypted_auth) {
            resolvedAuthType = "bearer";
            encryptedAuth = existing.encrypted_auth;
            authStatusLabel = "yes (preserved existing encrypted credential)";
          }
        } else {
          if (authType === "oauth2") {
            throw new Error(
              `OAuth 2.0 configuration is required before connecting an OAuth server. Add '${alias}' in the Control Panel (/admin) first.`,
            );
          }
          if (authType === "bearer") {
            throw new Error(
              "authType 'bearer' requires a non-empty authHeader.",
            );
          }
        }

        const { tools, resolvedTransport } = await discoverRemoteMcp(
          url,
          effectiveAuth,
          transport,
        );

        const hasExplicitMeta =
          normalizedGroup !== undefined ||
          normalizedDescription !== undefined ||
          authType !== undefined;
        const hasExistingMeta =
          existing !== null &&
          (existing.group_name !== undefined ||
            existing.description !== undefined ||
            existing.auth_type === "oauth2");

        if (hasExplicitMeta || hasExistingMeta) {
          await upsertMcpServer(env.DB, {
            alias,
            url,
            transportType: resolvedTransport,
            encryptedAuth,
            toolsCache: tools,
            groupName: normalizedGroup ?? existing?.group_name,
            description:
              normalizedDescription !== undefined
                ? normalizedDescription
                : existing?.description,
            authType: resolvedAuthType,
            encryptedOAuthConfig: preservedOAuthConfig,
            encryptedOAuthTokens: preservedOAuthTokens,
            oauthExpiresAt: preservedOAuthExpiresAt,
          });
        } else {
          await upsertMcpServer(env.DB, {
            alias,
            url,
            transportType: resolvedTransport,
            encryptedAuth,
            toolsCache: tools,
          });
        }

        const finalGroup =
          normalizedGroup ?? existing?.group_name ?? "General";
        const toolLines =
          tools.length > 0
            ? tools
                .map(
                  (tool) =>
                    `- ${tool.name}${tool.description ? `: ${tool.description}` : ""}`,
                )
                .join("\n")
            : "(No tools advertised by this server)";

        const responseText = [
          `Connected MCP server '${alias}' successfully.`,
          `Group: ${finalGroup}`,
          `URL: ${url}`,
          `Resolved Transport: ${resolvedTransport}`,
          `Auth Mode: ${resolvedAuthType}`,
          `Auth Configured: ${authStatusLabel}`,
          `Discovered Tools (${tools.length}):`,
          toolLines,
        ].join("\n");

        return {
          content: [{ type: "text" as const, text: responseText }],
        };
      } catch (error) {
        const safeMessage = getSafeErrorMessage(error, [
          ...secretsToRedact,
          effectiveAuth,
        ]);
        return {
          isError: true,
          content: [
            {
              type: "text" as const,
              text: `Failed to connect MCP '${alias}': ${safeMessage}`,
            },
          ],
        };
      }
    },
  );

  // 2) edit_mcp
  server.registerTool(
    "edit_mcp",
    {
      description:
        "Edit an existing connected remote MCP server (rename alias, move to another group, update description, URL, transport, or authHeader, clear stored credentials, or refresh cached tools).",
      inputSchema: {
        alias: z
          .string()
          .min(1)
          .max(64)
          .describe("Current alias of the MCP server to edit"),
        newAlias: z
          .string()
          .min(1)
          .max(64)
          .regex(ALIAS_REGEX, ALIAS_ERROR_MSG)
          .optional()
          .describe("Optional new unique alias for renaming this MCP server"),
        group: z
          .string()
          .max(40)
          .optional()
          .describe('Optional new group name (empty string resets to "General")'),
        description: z
          .string()
          .max(500)
          .optional()
          .describe("Optional updated server description"),
        url: z
          .string()
          .url()
          .optional()
          .describe("Optional updated remote MCP endpoint URL (http:// or https://)"),
        transport: z
          .enum(["auto", "streamable-http", "sse"])
          .optional()
          .describe("Optional updated transport preference"),
        authHeader: z
          .string()
          .optional()
          .describe("Optional new full Authorization header value (encrypts at rest and switches auth mode to bearer)"),
        clearAuth: z
          .boolean()
          .optional()
          .default(false)
          .describe("Set to true to remove stored credentials and switch auth mode to none"),
        refreshTools: z
          .boolean()
          .optional()
          .default(false)
          .describe("Set to true to re-connect to the remote server and refresh cached tools"),
      },
    },
    async ({
      alias,
      newAlias,
      group,
      description,
      url,
      transport,
      authHeader,
      clearAuth,
      refreshTools,
    }) => {
      if (isReadOnly) {
        return readOnlyErrorResponse("edit_mcp");
      }

      const trimmedAuth = authHeader?.trim();
      const hasNewAuth = Boolean(trimmedAuth && trimmedAuth.length > 0);
      const secretsToRedact: Array<string | undefined | null> = [
        env.SECRET_SLUG,
        env.ENCRYPTION_KEY,
        trimmedAuth,
      ];

      try {
        const db = requireDbBinding(env);
        if (clearAuth && hasNewAuth) {
          throw new Error(
            "Cannot provide both authHeader and clearAuth=true at the same time.",
          );
        }

        const existing = await getMcpServerByAlias(db, alias);
        if (!existing) {
          return {
            isError: true,
            content: [
              {
                type: "text" as const,
                text: `MCP server '${alias}' not found. Call list_mcps to see connected servers.`,
              },
            ],
          };
        }

        const trimmedNewAlias = newAlias?.trim();
        const hasAliasRename = Boolean(
          trimmedNewAlias && trimmedNewAlias !== alias,
        );

        const hasAnyChange =
          hasAliasRename ||
          group !== undefined ||
          description !== undefined ||
          url !== undefined ||
          transport !== undefined ||
          hasNewAuth ||
          clearAuth ||
          refreshTools;

        if (!hasAnyChange) {
          return {
            isError: true,
            content: [
              {
                type: "text" as const,
                text: "No changes provided to edit_mcp. Specify at least one field to update or set refreshTools=true.",
              },
            ],
          };
        }

        if (hasAliasRename && trimmedNewAlias) {
          const conflict = await getMcpServerByAlias(env.DB, trimmedNewAlias);
          if (conflict) {
            return {
              isError: true,
              content: [
                {
                  type: "text" as const,
                  text: `Cannot rename '${alias}' to '${trimmedNewAlias}': an MCP server with alias '${trimmedNewAlias}' already exists.`,
                },
              ],
            };
          }
        }

        const normalizedGroup =
          group !== undefined ? normalizeGroupName(group) : undefined;
        const normalizedDescription =
          description !== undefined ? description.trim().slice(0, 500) : undefined;

        if (url !== undefined) {
          validateRemoteMcpUrl(url);
        }

        const patch: UpdateMcpServerMetaPatch = {};
        if (trimmedNewAlias && trimmedNewAlias !== alias) {
          patch.newAlias = trimmedNewAlias;
        }
        if (normalizedGroup !== undefined) {
          patch.groupName = normalizedGroup;
        }
        if (normalizedDescription !== undefined) {
          patch.description = normalizedDescription;
        }
        if (url !== undefined) {
          patch.url = url;
        }
        if (transport !== undefined) {
          patch.transportType = transport;
        }

        if (hasNewAuth && trimmedAuth) {
          const encryptionKey = requireEncryptionKey(env);
          patch.authType = "bearer";
          patch.encryptedAuth = await encryptSecret(trimmedAuth, encryptionKey);
          patch.encryptedOAuthConfig = null;
          patch.encryptedOAuthTokens = null;
          patch.oauthExpiresAt = null;
        } else if (clearAuth) {
          patch.authType = "none";
          patch.encryptedAuth = null;
          patch.encryptedOAuthConfig = null;
          patch.encryptedOAuthTokens = null;
          patch.oauthExpiresAt = null;
        }

        const finalUrl = patch.url ?? existing.url;
        const finalTransport = patch.transportType ?? existing.transport_type;
        let discoveredToolsCount: number | undefined;

        if (refreshTools) {
          const candidateRecord: McpServerRecord = {
            ...existing,
            url: finalUrl,
            transport_type: finalTransport,
            auth_type: patch.authType ?? existing.auth_type,
            encrypted_auth:
              patch.encryptedAuth !== undefined
                ? patch.encryptedAuth
                : existing.encrypted_auth,
            encrypted_oauth_config:
              patch.encryptedOAuthConfig !== undefined
                ? patch.encryptedOAuthConfig
                : existing.encrypted_oauth_config,
            encrypted_oauth_tokens:
              patch.encryptedOAuthTokens !== undefined
                ? patch.encryptedOAuthTokens
                : existing.encrypted_oauth_tokens,
            oauth_expires_at:
              patch.oauthExpiresAt !== undefined
                ? patch.oauthExpiresAt
                : existing.oauth_expires_at,
          };

          const resolved = await resolveServerAuthHeader({
            db: env.DB,
            record: candidateRecord,
            encryptionKey: env.ENCRYPTION_KEY,
          });
          secretsToRedact.push(...resolved.secretsToRedact);

          const discovered = await discoverRemoteMcp(
            finalUrl,
            resolved.authHeader,
            finalTransport,
          );
          patch.transportType = discovered.resolvedTransport;
          patch.toolsCache = discovered.tools;
          discoveredToolsCount = discovered.tools.length;
        }

        const updated = await updateMcpServerMeta(env.DB, alias, patch);
        if (!updated) {
          throw new Error(`Failed to update MCP '${alias}'.`);
        }

        const finalAlias = patch.newAlias ?? alias;
        const finalGroup =
          patch.groupName ?? existing.group_name ?? "General";
        const finalAuthType: AuthType =
          patch.authType ??
          existing.auth_type ??
          ((patch.encryptedAuth ?? existing.encrypted_auth) ? "bearer" : "none");

        const summaryLines = [
          `Updated MCP server '${finalAlias}' successfully.`,
          ...(finalAlias !== alias ? [`Previous Alias: ${alias}`] : []),
          `Group: ${finalGroup}`,
          `URL: ${finalUrl}`,
          `Transport: ${patch.transportType ?? finalTransport}`,
          `Auth Mode: ${finalAuthType}`,
          ...(discoveredToolsCount !== undefined
            ? [`Refreshed Tools: ${discoveredToolsCount}`]
            : []),
        ];

        return {
          content: [{ type: "text" as const, text: summaryLines.join("\n") }],
        };
      } catch (error) {
        const safeMessage = getSafeErrorMessage(error, secretsToRedact);
        return {
          isError: true,
          content: [
            {
              type: "text" as const,
              text: `Failed to edit MCP '${alias}': ${safeMessage}`,
            },
          ],
        };
      }
    },
  );

  // 3) list_mcps
  server.registerTool(
    "list_mcps",
    {
      description:
        "List currently connected remote MCP servers, their groups, auth modes, and cached tools. Optionally filter by a single alias or group, or set includeSchemas to false for a compact overview.",
      inputSchema: {
        alias: z
          .string()
          .min(1)
          .max(64)
          .optional()
          .describe(
            "Optional server alias to filter results to a single connected MCP server",
          ),
        group: z
          .string()
          .max(40)
          .optional()
          .describe("Optional group name to filter connected MCP servers"),
        includeSchemas: z
          .boolean()
          .optional()
          .default(true)
          .describe(
            "Whether to include full JSON inputSchema for each tool (default: true; set false for a compact overview)",
          ),
      },
    },
    async ({ alias, group, includeSchemas }) => {
      try {
        const db = requireDbBinding(env);
        const trimmedGroup = group?.trim();
        const normalizedGroup =
          trimmedGroup && trimmedGroup.length > 0
            ? normalizeGroupName(trimmedGroup)
            : undefined;

        const rawServers = normalizedGroup
          ? await listMcpServers(db, { group: normalizedGroup })
          : await listMcpServers(db);
        const allServers = allowedGroupSet
          ? rawServers.filter((srv) =>
              isGroupAllowed(srv.group_name, allowedGroupSet),
            )
          : rawServers;
        const trimmedAlias = alias?.trim();
        const showSchemas = includeSchemas ?? true;

        if (trimmedAlias && trimmedAlias.length > 0) {
          const matched = allServers.find((srv) => srv.alias === trimmedAlias);
          if (!matched) {
            const notFoundHint =
              allServers.length === 0
                ? normalizedGroup
                  ? `No remote MCP servers are currently connected in group '${normalizedGroup}'.`
                  : "No remote MCP servers are currently connected; use connect_mcp to add one."
                : "Call list_mcps without an alias to see all connected servers.";
            return {
              isError: true,
              content: [
                {
                  type: "text" as const,
                  text: `MCP server '${trimmedAlias}' not found. ${notFoundHint}`,
                },
              ],
            };
          }

          const modeSuffix = showSchemas
            ? ""
            : " [compact mode: inputSchemas omitted]";

          return {
            content: [
              {
                type: "text" as const,
                text: `Connected MCP Server '${matched.alias}'${modeSuffix}:\n\n${formatServerSection(matched, showSchemas)}`,
              },
            ],
          };
        }

        if (allServers.length === 0) {
          const emptyMsg = normalizedGroup
            ? `No remote MCP servers found in group '${normalizedGroup}'. Use connect_mcp with group="${normalizedGroup}" or edit_mcp to assign servers.`
            : "No remote MCP servers are currently connected. Use connect_mcp with an alias, URL, and optional authHeader to add one.";
          return {
            content: [
              {
                type: "text" as const,
                text: emptyMsg,
              },
            ],
          };
        }

        const sections = allServers.map((srv) =>
          formatServerSection(srv, showSchemas),
        );

        const groupSuffix = normalizedGroup
          ? ` in group '${normalizedGroup}'`
          : "";
        const modeSuffix = showSchemas
          ? ""
          : " [compact mode: inputSchemas omitted — pass alias with includeSchemas=true to inspect full tool schemas]";

        return {
          content: [
            {
              type: "text" as const,
              text: `Connected MCP Servers (${allServers.length})${groupSuffix}${modeSuffix}:\n\n${sections.join("\n\n")}`,
            },
          ],
        };
      } catch (error) {
        const safeMessage = getSafeErrorMessage(error, [
          env.SECRET_SLUG,
          env.ENCRYPTION_KEY,
        ]);
        return {
          isError: true,
          content: [
            {
              type: "text" as const,
              text: `Failed to list connected MCP servers: ${safeMessage}`,
            },
          ],
        };
      }
    },
  );

  // 4) call_tool
  server.registerTool(
    "call_tool",
    {
      description:
        "Execute a tool on a connected remote MCP server by alias and toolName (supports No-Auth, Bearer, and OAuth 2.0 servers). Automatically logs execution telemetry to D1 and offloads outputs exceeding 15,000 characters to R2.",
      inputSchema: {
        alias: z
          .string()
          .min(1)
          .describe("Alias of the connected remote MCP server"),
        toolName: z
          .string()
          .min(1)
          .describe("Name of the tool to invoke on the remote MCP server"),
        args: z
          .record(z.string(), z.unknown())
          .optional()
          .default({})
          .describe("JSON arguments object to pass to the remote tool"),
      },
    },
    async ({ alias, toolName, args }) => {
      const startTime = Date.now();
      const secretsToRedact: Array<string | undefined | null> = [
        env.SECRET_SLUG,
        env.ENCRYPTION_KEY,
      ];

      try {
        const db = requireDbBinding(env);
        const record = await getMcpServerByAlias(db, alias);
        if (!record) {
          return {
            isError: true,
            content: [
              {
                type: "text" as const,
                text: `MCP server '${alias}' not found. Call list_mcps to see connected servers.`,
              },
            ],
          };
        }

        if (!isGroupAllowed(record.group_name, allowedGroupSet)) {
          return {
            isError: true,
            content: [
              {
                type: "text" as const,
                text: `Access denied: MCP server '${alias}' belongs to group '${record.group_name ?? "General"}', which is outside this agent's allowed groups.`,
              },
            ],
          };
        }

        const resolvedAuth = await resolveServerAuthHeader({
          db,
          record,
          encryptionKey: env.ENCRYPTION_KEY,
        });
        secretsToRedact.push(...resolvedAuth.secretsToRedact);

        let result: Awaited<ReturnType<typeof executeRemoteTool>>;
        try {
          result = await executeRemoteTool({
            url: record.url,
            authHeader: resolvedAuth.authHeader,
            transportType: record.transport_type,
            toolName,
            args,
          });
        } catch (firstError) {
          if (
            record.auth_type === "oauth2" &&
            isUnauthorizedRemoteCallError(firstError)
          ) {
            const firstSafe = getSafeErrorMessage(firstError, secretsToRedact);
            try {
              const refreshedAuth = await resolveServerAuthHeader({
                db,
                record,
                encryptionKey: env.ENCRYPTION_KEY,
                forceRefresh: true,
              });
              secretsToRedact.push(...refreshedAuth.secretsToRedact);
              result = await executeRemoteTool({
                url: record.url,
                authHeader: refreshedAuth.authHeader,
                transportType: record.transport_type,
                toolName,
                args,
              });
            } catch (retryError) {
              const retrySafe = getSafeErrorMessage(
                retryError,
                secretsToRedact,
              );
              throw new Error(
                `${retrySafe} (after initial 401: ${firstSafe})`,
              );
            }
          } else {
            throw firstError;
          }
        }

        const safeRawText = result.isError
          ? redactSensitiveText(result.rawText, secretsToRedact)
          : result.rawText;

        const offloadResult =
          safeRawText.length > LARGE_OUTPUT_THRESHOLD
            ? await offloadLargeOutputIfNeeded(
                requireStorageBinding(env),
                alias,
                toolName,
                safeRawText,
              )
            : { offloaded: false as const, text: safeRawText };

        const responseText = offloadResult.offloaded
          ? offloadResult.summaryText
          : offloadResult.text;

        await logToolExecution(db, {
          alias,
          tool_name: toolName,
          status: result.isError ? "error" : "success",
          duration_ms: Date.now() - startTime,
          r2_output_key: offloadResult.offloaded ? offloadResult.key : null,
          error_message: result.isError ? responseText.slice(0, 500) : null,
          agent_name: normalizedAgentName,
        });

        return {
          isError: result.isError,
          content: [{ type: "text" as const, text: responseText }],
        };
      } catch (error) {
        const safeMessage = getSafeErrorMessage(error, secretsToRedact);
        if (env?.DB) {
          try {
            await logToolExecution(env.DB, {
              alias,
              tool_name: toolName,
              status: "error",
              duration_ms: Date.now() - startTime,
              r2_output_key: null,
              error_message: safeMessage.slice(0, 500),
              agent_name: normalizedAgentName,
            });
          } catch {
            // Preserve structured MCP error response even if audit logging fails
          }
        }

        return {
          isError: true,
          content: [
            {
              type: "text" as const,
              text: `Failed to execute tool '${toolName}' on MCP '${alias}': ${safeMessage}`,
            },
          ],
        };
      }
    },
  );

  // 5) disconnect_mcp
  server.registerTool(
    "disconnect_mcp",
    {
      description:
        "Disconnect and permanently remove a registered remote MCP server, its encrypted credentials, and its cached tool schemas from D1.",
      inputSchema: {
        alias: z
          .string()
          .min(1)
          .describe("Alias of the remote MCP server to disconnect"),
      },
    },
    async ({ alias }) => {
      if (isReadOnly) {
        return readOnlyErrorResponse("disconnect_mcp");
      }

      try {
        const db = requireDbBinding(env);
        const deleted = await deleteMcpServer(db, alias);
        if (!deleted) {
          return {
            isError: true,
            content: [
              {
                type: "text" as const,
                text: `MCP server '${alias}' not found. Call list_mcps to see connected servers.`,
              },
            ],
          };
        }

        return {
          content: [
            {
              type: "text" as const,
              text: `Disconnected and removed MCP server '${alias}' from mcp-nexus.`,
            },
          ],
        };
      } catch (error) {
        const safeMessage = getSafeErrorMessage(error, [
          env.SECRET_SLUG,
          env.ENCRYPTION_KEY,
        ]);
        return {
          isError: true,
          content: [
            {
              type: "text" as const,
              text: `Failed to disconnect MCP '${alias}': ${safeMessage}`,
            },
          ],
        };
      }
    },
  );

  // 6) read_r2_output
  server.registerTool(
    "read_r2_output",
    {
      description:
        "Read paginated chunks of an oversized remote tool output that was offloaded to Cloudflare R2.",
      inputSchema: {
        key: z
          .string()
          .min(1)
          .describe(
            'Exact R2 object key (starting with "outputs/") returned by call_tool',
          ),
        offset: z
          .number()
          .int()
          .min(0)
          .optional()
          .default(0)
          .describe("Character offset to start reading from (default: 0)"),
        limit: z
          .number()
          .int()
          .min(1)
          .max(15000)
          .optional()
          .default(12000)
          .describe(
            "Maximum number of characters to return (1-15000, default: 12000)",
          ),
      },
    },
    async ({ key, offset, limit }) => {
      try {
        const storage = requireStorageBinding(env);
        const chunk = await readR2Output(storage, key, offset, limit);
        const header = [
          `R2 Key: ${chunk.key}`,
          `Range: ${chunk.offset}..${chunk.offset + chunk.returnedLength} of ${chunk.totalLength} chars (returned: ${chunk.returnedLength})`,
          `Has More: ${chunk.hasMore}`,
          `Next Offset: ${chunk.nextOffset ?? "null"}`,
          "",
          "--- Content ---",
          chunk.content,
        ].join("\n");

        return {
          content: [{ type: "text" as const, text: header }],
        };
      } catch (error) {
        const safeMessage = getSafeErrorMessage(error, [
          env.SECRET_SLUG,
          env.ENCRYPTION_KEY,
        ]);
        return {
          isError: true,
          content: [
            {
              type: "text" as const,
              text: `Failed to read R2 output '${key}': ${safeMessage}`,
            },
          ],
        };
      }
    },
  );

  return server;
}
