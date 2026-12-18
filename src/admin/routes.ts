// Authenticated Admin REST Control API & OAuth 2.0 callback routes

import { Hono, type Context } from "hono";
import { z } from "zod";
import { discoverRemoteMcp, discoverRemoteMcpForRecord } from "../proxy/client";
import {
  buildAuthorizationUrl,
  exchangeAuthorizationCode,
  fetchClientCredentialsToken,
  generatePkcePair,
  validateOAuthConfig,
} from "../proxy/oauth";
import { validateRemoteMcpUrl } from "../proxy/transport";
import {
  allocateUniqueShortId,
  consumeOAuthState,
  DEFAULT_GROUP_NAME,
  deleteMcpGroup,
  deleteMcpServer,
  getGatewaySetting,
  getMcpGroup,
  getMcpServerByAlias,
  listExecutionLogs,
  listGroups,
  listMcpServers,
  MASTER_AI_INSTRUCTION_KEY,
  MAX_AI_INSTRUCTION_LENGTH,
  MAX_MASTER_INSTRUCTION_LENGTH,
  normalizeGroupName,
  resolveMcpServerByIdentifier,
  saveOAuthState,
  setGatewaySetting,
  updateMcpServerMeta,
  updateOAuthTokens,
  upsertMcpGroup,
  upsertMcpServer,
  type UpdateMcpServerMetaPatch,
} from "../storage/d1";
import { readR2Output } from "../storage/r2";
import {
  APP_VERSION,
  type AuthType,
  type CachedToolSchema,
  type Env,
  type McpServerPublicInfo,
  type McpServerRecord,
  type OAuth2Config,
} from "../types";
import {
  decryptSecret,
  encryptSecret,
  redactSensitiveText,
} from "../utils/crypto";
import { getAuthenticatedSession, requireAdminSession } from "./auth";

const ALIAS_REGEX = /^[a-zA-Z0-9_-]+$/;
const ALIAS_ERROR =
  "Alias may only contain letters, numbers, underscores, and hyphens.";
const UNBOUND_DB_MESSAGE =
  "D1 database binding (DB) is not available yet. If this is your first Cloudflare Pages deployment, trigger a Retry deployment so auto-provisioned bindings attach.";
const UNBOUND_R2_MESSAGE =
  "R2 storage binding (STORAGE) is not available yet. If this is your first Cloudflare Pages deployment, trigger a Retry deployment so auto-provisioned bindings attach.";

const oauthConfigInputSchema = z.object({
  grantType: z.enum(["authorization_code", "client_credentials"]),
  authorizationUrl: z.string().trim().optional(),
  tokenUrl: z.string().trim().min(1, "OAuth tokenUrl is required."),
  clientId: z.string().trim().min(1, "OAuth clientId is required."),
  clientSecret: z.string().optional(),
  clearClientSecret: z.boolean().optional().default(false),
  scopes: z.string().optional(),
});

const createServerSchema = z.object({
  alias: z.string().trim().min(1).max(64).regex(ALIAS_REGEX, ALIAS_ERROR),
  group: z.string().max(40).optional(),
  description: z.string().max(500).optional(),
  aiInstruction: z.string().max(MAX_AI_INSTRUCTION_LENGTH).optional(),
  url: z.string().trim().url("Valid http:// or https:// URL is required."),
  transport: z
    .enum(["auto", "streamable-http", "sse"])
    .optional()
    .default("auto"),
  authType: z.enum(["none", "bearer", "oauth2"]).optional().default("none"),
  authHeader: z.string().optional(),
  oauthConfig: oauthConfigInputSchema.optional(),
  testConnection: z.boolean().optional().default(true),
});

const updateServerSchema = z.object({
  newAlias: z
    .string()
    .trim()
    .min(1)
    .max(64)
    .regex(ALIAS_REGEX, ALIAS_ERROR)
    .optional(),
  group: z.string().max(40).optional(),
  description: z.string().max(500).optional(),
  aiInstruction: z.string().max(MAX_AI_INSTRUCTION_LENGTH).optional(),
  url: z.string().trim().url("Valid http:// or https:// URL is required.").optional(),
  transport: z.enum(["auto", "streamable-http", "sse"]).optional(),
  authType: z.enum(["none", "bearer", "oauth2"]).optional(),
  authHeader: z.string().optional(),
  clearAuth: z.boolean().optional().default(false),
  oauthConfig: oauthConfigInputSchema.optional(),
  refreshTools: z.boolean().optional().default(false),
});

const createGroupSchema = z.object({
  name: z.string().trim().min(1, "Group name is required.").max(40),
  description: z.string().max(500).optional().default(""),
  aiInstruction: z
    .string()
    .max(MAX_AI_INSTRUCTION_LENGTH)
    .optional()
    .default(""),
});

const updateGroupSchema = z.object({
  newName: z.string().trim().min(1).max(40).optional(),
  description: z.string().max(500).optional(),
  aiInstruction: z.string().max(MAX_AI_INSTRUCTION_LENGTH).optional(),
});

const updateInstructionsSchema = z.object({
  masterInstruction: z
    .string()
    .max(
      MAX_MASTER_INSTRUCTION_LENGTH,
      `Master AI instruction cannot exceed ${MAX_MASTER_INSTRUCTION_LENGTH} characters.`,
    ),
});

function isSchemaMigrationPendingError(message: string): boolean {
  return message.includes("schema migration is pending");
}

function requireEncryptionKey(env: Env): string {
  const key = env.ENCRYPTION_KEY?.trim();
  if (!key) {
    throw new Error(
      "Server misconfigured: ENCRYPTION_KEY is not set in environment.",
    );
  }
  return key;
}

function getSafeError(
  error: unknown,
  secrets: ReadonlyArray<string | undefined | null>,
): string {
  const raw = error instanceof Error ? error.message : String(error);
  return redactSensitiveText(raw, secrets);
}

function resolvePublicOrigin(c: Context<{ Bindings: Env }>): string {
  const rawUrl = new URL(c.req.url);
  const forwardedProto = c.req
    .header("x-forwarded-proto")
    ?.split(",")[0]
    ?.trim()
    .toLowerCase();
  const forwardedHost = c.req
    .header("x-forwarded-host")
    ?.split(",")[0]
    ?.trim();
  const hostHeader = c.req.header("host")?.trim();

  const proto =
    forwardedProto === "https" || forwardedProto === "http"
      ? `${forwardedProto}:`
      : rawUrl.protocol;
  const candidateHost = forwardedHost || hostHeader || rawUrl.host;

  try {
    return new URL(`${proto}//${candidateHost}`).origin;
  } catch {
    return rawUrl.origin;
  }
}

function resolveCallbackRedirectUri(c: Context<{ Bindings: Env }>): string {
  return `${resolvePublicOrigin(c)}/api/oauth/callback`;
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function renderOAuthCallbackHtml(params: {
  ok: boolean;
  title: string;
  message: string;
  alias?: string;
}): string {
  const statusColor = params.ok ? "#0f766e" : "#b91c1c";
  const statusBadge = params.ok ? "Authorized" : "Authorization Failed";

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${escapeHtml(params.title)} — mcp-nexus</title>
  <style>
    body {
      margin: 0;
      min-height: 100vh;
      display: grid;
      place-items: center;
      background: #0f172a;
      color: #f8fafc;
      font-family: ui-sans-serif, system-ui, -apple-system, sans-serif;
      padding: 20px;
    }
    .card {
      width: 100%;
      max-width: 460px;
      background: #1e293b;
      border: 1px solid #334155;
      border-radius: 12px;
      padding: 24px;
      box-sizing: border-box;
    }
    .badge {
      display: inline-block;
      padding: 4px 10px;
      border-radius: 6px;
      font-size: 12px;
      font-weight: 600;
      background: ${statusColor};
      color: #ffffff;
      margin-bottom: 12px;
    }
    h1 {
      margin: 0 0 8px;
      font-size: 18px;
      font-weight: 600;
    }
    p {
      margin: 0 0 20px;
      font-size: 14px;
      line-height: 1.5;
      color: #cbd5e1;
      word-break: break-word;
    }
    .actions {
      display: flex;
      gap: 10px;
    }
    .btn {
      display: inline-block;
      padding: 9px 14px;
      border-radius: 8px;
      font-size: 13px;
      font-weight: 600;
      text-decoration: none;
      border: 1px solid #475569;
      background: #334155;
      color: #f8fafc;
      cursor: pointer;
    }
    .btn-primary {
      background: #2563eb;
      border-color: #2563eb;
    }
  </style>
</head>
<body>
  <div class="card" id="oauth-card" data-ok="${params.ok ? "1" : "0"}" data-alias="${escapeHtml(params.alias ?? "")}">
    <div class="badge">${escapeHtml(statusBadge)}</div>
    <h1>${escapeHtml(params.title)}</h1>
    <p>${escapeHtml(params.message)}</p>
    <div class="actions">
      <a class="btn btn-primary" href="/admin">Back to Control Panel</a>
      <button class="btn" id="close-btn" type="button">Close Window</button>
    </div>
  </div>
  <script>
    (function () {
      var card = document.getElementById("oauth-card");
      var isOk = card ? card.getAttribute("data-ok") === "1" : false;
      var aliasVal = card ? card.getAttribute("data-alias") : "";
      var payload = {
        type: "mcp-nexus-oauth-complete",
        ok: isOk,
        alias: aliasVal || null
      };
      try {
        if (window.opener && !window.opener.closed) {
          window.opener.postMessage(payload, window.location.origin);
        }
      } catch (_) {}
      var btn = document.getElementById("close-btn");
      if (btn) {
        btn.addEventListener("click", function () {
          window.close();
          window.location.href = "/admin";
        });
      }
      if (isOk && window.opener) {
        setTimeout(function () { window.close(); }, 1200);
      }
    })();
  </script>
</body>
</html>`;
}

async function getPublicServerByAlias(
  db: D1Database,
  alias: string,
): Promise<McpServerPublicInfo | null> {
  const all = await listMcpServers(db);
  return all.find((item) => item.alias === alias) ?? null;
}

export function createAdminApiRoutes(): Hono<{ Bindings: Env }> {
  const router = new Hono<{ Bindings: Env }>();

  // Gate all control-plane endpoints behind HMAC session + Origin/Referer guard
  router.use("/api/admin/*", requireAdminSession);

  // Guard all D1-backed Control API endpoints if DB binding has not attached yet
  router.use("/api/admin/*", async (c, next) => {
    if (c.req.path !== "/api/admin/r2" && !c.env?.DB) {
      return c.json(
        {
          error: UNBOUND_DB_MESSAGE,
          code: "UNBOUND_D1",
        },
        503,
      );
    }
    await next();
  });

  // 1) GET /api/admin/overview
  router.get("/api/admin/overview", async (c) => {
    const [servers, groups, recentLogs, masterSetting] = await Promise.all([
      listMcpServers(c.env.DB),
      listGroups(c.env.DB),
      listExecutionLogs(c.env.DB, { limit: 10 }),
      getGatewaySetting(c.env.DB, MASTER_AI_INSTRUCTION_KEY),
    ]);

    const authBreakdown = { none: 0, bearer: 0, oauth2: 0 };
    let totalTools = 0;
    let oauthPendingCount = 0;

    for (const srv of servers) {
      totalTools += srv.tools.length;
      if (srv.auth_type === "bearer") {
        authBreakdown.bearer++;
      } else if (srv.auth_type === "oauth2") {
        authBreakdown.oauth2++;
        if (srv.oauth_status === "pending" || srv.oauth_status === "expired") {
          oauthPendingCount++;
        }
      } else {
        authBreakdown.none++;
      }
    }

    const origin = resolvePublicOrigin(c);
    const slug = c.env.SECRET_SLUG?.trim() ?? "";
    const hasSlug = slug.length > 0;
    const hasMasterInstruction = Boolean(
      masterSetting?.value && masterSetting.value.trim().length > 0,
    );

    return c.json({
      version: APP_VERSION,
      hasMasterInstruction,
      stats: {
        totalServers: servers.length,
        totalGroups: groups.length,
        totalTools,
        recentLogCount: recentLogs.length,
        oauthPendingCount,
        hasMasterInstruction,
        authBreakdown,
      },
      groups,
      gateway: {
        secretConfigured: hasSlug,
        mcpPath: hasSlug ? `/${slug}/mcp` : null,
        ssePath: hasSlug ? `/${slug}/sse` : null,
        mcpUrl: hasSlug ? `${origin}/${slug}/mcp` : null,
        sseUrl: hasSlug ? `${origin}/${slug}/sse` : null,
        oauthCallbackUrl: `${origin}/api/oauth/callback`,
      },
    });
  });

  // 2) GET /api/admin/servers
  router.get("/api/admin/servers", async (c) => {
    const groupQuery = c.req.query("group")?.trim();
    const authTypeQuery = c.req.query("authType")?.trim();
    const searchQuery = c.req.query("q")?.trim().toLowerCase();

    let normalizedGroup: string | undefined;
    if (groupQuery) {
      try {
        normalizedGroup = normalizeGroupName(groupQuery);
      } catch (error) {
        return c.json(
          { error: error instanceof Error ? error.message : "Invalid group name." },
          400,
        );
      }
    }

    if (
      authTypeQuery &&
      authTypeQuery !== "none" &&
      authTypeQuery !== "bearer" &&
      authTypeQuery !== "oauth2"
    ) {
      return c.json(
        { error: "Invalid authType filter. Expected none, bearer, or oauth2." },
        400,
      );
    }

    const [filteredServers, groups] = await Promise.all([
      normalizedGroup
        ? listMcpServers(c.env.DB, { group: normalizedGroup })
        : listMcpServers(c.env.DB),
      listGroups(c.env.DB),
    ]);

    const servers = filteredServers.filter((srv) => {
      if (authTypeQuery && srv.auth_type !== authTypeQuery) {
        return false;
      }
      if (searchQuery) {
        const haystacks = [
          srv.alias.toLowerCase(),
          (srv.short_id ?? "").toLowerCase(),
          srv.group_name.toLowerCase(),
          srv.description.toLowerCase(),
          (srv.ai_instruction ?? "").toLowerCase(),
          srv.url.toLowerCase(),
          ...srv.tools.map((t) => t.name.toLowerCase()),
        ];
        if (!haystacks.some((h) => h.includes(searchQuery))) {
          return false;
        }
      }
      return true;
    });

    return c.json({ servers, groups });
  });

  // 3) POST /api/admin/servers
  router.post("/api/admin/servers", async (c) => {
    let body: unknown;
    try {
      body = await c.req.json();
    } catch {
      return c.json({ error: "Invalid JSON request body." }, 400);
    }

    const parsed = createServerSchema.safeParse(body);
    if (!parsed.success) {
      return c.json(
        {
          error: "Validation failed",
          details: parsed.error.issues.map((i) => i.message),
        },
        400,
      );
    }

    const data = parsed.data;
    const secretsToRedact: Array<string | undefined | null> = [
      c.env.SECRET_SLUG,
      c.env.ENCRYPTION_KEY,
      c.env.ADMIN_PASSWORD,
      data.authHeader,
      data.oauthConfig?.clientSecret,
    ];

    try {
      const groupName = normalizeGroupName(data.group);
      const description = (data.description ?? "").trim().slice(0, 500);
      const aiInstruction = (data.aiInstruction ?? "")
        .trim()
        .slice(0, MAX_AI_INSTRUCTION_LENGTH);
      validateRemoteMcpUrl(data.url);

      const existing = await getMcpServerByAlias(c.env.DB, data.alias);
      if (existing) {
        return c.json(
          { error: `MCP server '${data.alias}' already exists.` },
          409,
        );
      }

      let resolvedTransport = data.transport;
      let tools: CachedToolSchema[] = [];
      let encryptedAuth: string | null = null;
      let encryptedOAuthConfig: string | null = null;
      let encryptedOAuthTokens: string | null = null;
      let oauthExpiresAt: string | null = null;
      let needsOAuthConsent = false;

      if (data.authType === "none") {
        if (data.authHeader?.trim()) {
          return c.json(
            { error: "Cannot provide authHeader when authType is 'none'." },
            400,
          );
        }
        if (data.testConnection) {
          const discovered = await discoverRemoteMcp(
            data.url,
            undefined,
            data.transport,
          );
          tools = discovered.tools;
          resolvedTransport = discovered.resolvedTransport;
        }
      } else if (data.authType === "bearer") {
        const trimmedAuth = data.authHeader?.trim();
        if (!trimmedAuth) {
          return c.json(
            { error: "authHeader is required when authType is 'bearer'." },
            400,
          );
        }
        const encryptionKey = requireEncryptionKey(c.env);
        encryptedAuth = await encryptSecret(trimmedAuth, encryptionKey);

        if (data.testConnection) {
          const discovered = await discoverRemoteMcp(
            data.url,
            trimmedAuth,
            data.transport,
          );
          tools = discovered.tools;
          resolvedTransport = discovered.resolvedTransport;
        }
      } else if (data.authType === "oauth2") {
        if (!data.oauthConfig) {
          return c.json(
            { error: "oauthConfig is required when authType is 'oauth2'." },
            400,
          );
        }
        const encryptionKey = requireEncryptionKey(c.env);
        const validatedConfig = validateOAuthConfig({
          grantType: data.oauthConfig.grantType,
          authorizationUrl: data.oauthConfig.authorizationUrl,
          tokenUrl: data.oauthConfig.tokenUrl,
          clientId: data.oauthConfig.clientId,
          clientSecret: data.oauthConfig.clientSecret,
          scopes: data.oauthConfig.scopes,
        });
        encryptedOAuthConfig = await encryptSecret(
          JSON.stringify(validatedConfig),
          encryptionKey,
        );

        if (validatedConfig.grantType === "client_credentials") {
          if (data.testConnection) {
            const tokenBundle = await fetchClientCredentialsToken(validatedConfig);
            secretsToRedact.push(tokenBundle.accessToken, tokenBundle.refreshToken);
            encryptedOAuthTokens = await encryptSecret(
              JSON.stringify(tokenBundle),
              encryptionKey,
            );
            oauthExpiresAt = tokenBundle.expiresAt ?? null;

            const bearerHeader = `${tokenBundle.tokenType?.trim() || "Bearer"} ${tokenBundle.accessToken}`;
            secretsToRedact.push(bearerHeader);
            const discovered = await discoverRemoteMcp(
              data.url,
              bearerHeader,
              data.transport,
            );
            tools = discovered.tools;
            resolvedTransport = discovered.resolvedTransport;
          }
        } else {
          // authorization_code PKCE requires interactive browser consent
          needsOAuthConsent = true;
        }
      }

      const shortId = await allocateUniqueShortId(c.env.DB);
      await upsertMcpServer(c.env.DB, {
        alias: data.alias,
        url: data.url,
        transportType: resolvedTransport,
        encryptedAuth,
        toolsCache: tools,
        groupName,
        description,
        aiInstruction,
        shortId,
        authType: data.authType,
        encryptedOAuthConfig,
        encryptedOAuthTokens,
        oauthExpiresAt,
      });

      const created = await getPublicServerByAlias(c.env.DB, data.alias);
      return c.json(
        {
          server: created,
          needsOAuthConsent,
          oauthCallbackUrl: resolveCallbackRedirectUri(c),
        },
        201,
      );
    } catch (error) {
      const safeMsg = getSafeError(error, secretsToRedact);
      const isValidation =
        safeMsg.startsWith("Invalid ") ||
        safeMsg.startsWith("Blocked ") ||
        safeMsg.startsWith("Unsupported ") ||
        safeMsg.startsWith("OAuth 2.0 clientId") ||
        safeMsg.startsWith("OAuth 2.0 tokenUrl") ||
        safeMsg.startsWith("OAuth 2.0 authorizationUrl");
      return c.json({ error: safeMsg }, isValidation ? 400 : 502);
    }
  });

  // 4) PATCH /api/admin/servers/:alias
  router.patch("/api/admin/servers/:alias", async (c) => {
    const rawIdentifier = c.req.param("alias");
    const existing = await resolveMcpServerByIdentifier(
      c.env.DB,
      rawIdentifier,
    );
    if (!existing) {
      return c.json({ error: `MCP server '${rawIdentifier}' not found.` }, 404);
    }

    const alias = existing.alias;

    let body: unknown;
    try {
      body = await c.req.json();
    } catch {
      return c.json({ error: "Invalid JSON request body." }, 400);
    }

    const parsed = updateServerSchema.safeParse(body);
    if (!parsed.success) {
      return c.json(
        {
          error: "Validation failed",
          details: parsed.error.issues.map((i) => i.message),
        },
        400,
      );
    }

    const data = parsed.data;
    const secretsToRedact: Array<string | undefined | null> = [
      c.env.SECRET_SLUG,
      c.env.ENCRYPTION_KEY,
      c.env.ADMIN_PASSWORD,
      data.authHeader,
      data.oauthConfig?.clientSecret,
    ];

    try {
      if (data.newAlias && data.newAlias !== alias) {
        const conflict = await resolveMcpServerByIdentifier(
          c.env.DB,
          data.newAlias,
        );
        if (conflict && conflict.alias !== alias) {
          return c.json(
            {
              error: `Cannot rename '${alias}' to '${data.newAlias}': alias already exists.`,
            },
            409,
          );
        }
      }

      if (data.url !== undefined) {
        validateRemoteMcpUrl(data.url);
      }

      const patch: UpdateMcpServerMetaPatch = {};
      if (data.newAlias && data.newAlias !== alias) {
        patch.newAlias = data.newAlias;
      }
      if (data.group !== undefined) {
        patch.groupName = normalizeGroupName(data.group);
      }
      if (data.description !== undefined) {
        patch.description = data.description.trim().slice(0, 500);
      }
      if (data.aiInstruction !== undefined) {
        patch.aiInstruction = data.aiInstruction
          .trim()
          .slice(0, MAX_AI_INSTRUCTION_LENGTH);
      }
      if (data.url !== undefined) {
        patch.url = data.url;
      }
      if (data.transport !== undefined) {
        patch.transportType = data.transport;
      }

      const currentAuthType: AuthType =
        existing.auth_type && existing.auth_type !== "none"
          ? existing.auth_type
          : existing.encrypted_auth
            ? "bearer"
            : "none";
      const targetAuthType: AuthType = data.clearAuth
        ? "none"
        : (data.authType ?? currentAuthType);

      if (data.clearAuth || targetAuthType === "none") {
        if (data.authHeader?.trim()) {
          return c.json(
            { error: "Cannot set authHeader when clearing or disabling auth." },
            400,
          );
        }
        patch.authType = "none";
        patch.encryptedAuth = null;
        patch.encryptedOAuthConfig = null;
        patch.encryptedOAuthTokens = null;
        patch.oauthExpiresAt = null;
      } else if (targetAuthType === "bearer") {
        const trimmedAuth = data.authHeader?.trim();
        if (trimmedAuth) {
          const encryptionKey = requireEncryptionKey(c.env);
          patch.authType = "bearer";
          patch.encryptedAuth = await encryptSecret(trimmedAuth, encryptionKey);
          patch.encryptedOAuthConfig = null;
          patch.encryptedOAuthTokens = null;
          patch.oauthExpiresAt = null;
        } else if (currentAuthType !== "bearer" || !existing.encrypted_auth) {
          return c.json(
            { error: "authHeader is required when switching to bearer auth." },
            400,
          );
        }
      } else if (targetAuthType === "oauth2") {
        const encryptionKey = requireEncryptionKey(c.env);
        let priorConfig: OAuth2Config | null = null;
        if (existing.encrypted_oauth_config) {
          try {
            priorConfig = JSON.parse(
              await decryptSecret(existing.encrypted_oauth_config, encryptionKey),
            ) as OAuth2Config;
            if (priorConfig.clientSecret) {
              secretsToRedact.push(priorConfig.clientSecret);
            }
          } catch {
            priorConfig = null;
          }
        }

        if (data.oauthConfig) {
          const newSecret = data.oauthConfig.clientSecret?.trim();
          const preservedSecret =
            !data.oauthConfig.clearClientSecret && !newSecret
              ? priorConfig?.clientSecret
              : newSecret;

          const validatedConfig = validateOAuthConfig({
            grantType: data.oauthConfig.grantType,
            authorizationUrl: data.oauthConfig.authorizationUrl,
            tokenUrl: data.oauthConfig.tokenUrl,
            clientId: data.oauthConfig.clientId,
            clientSecret: preservedSecret,
            scopes: data.oauthConfig.scopes,
          });

          patch.authType = "oauth2";
          patch.encryptedAuth = null;
          patch.encryptedOAuthConfig = await encryptSecret(
            JSON.stringify(validatedConfig),
            encryptionKey,
          );

          const clientChanged =
            !priorConfig ||
            priorConfig.grantType !== validatedConfig.grantType ||
            priorConfig.clientId !== validatedConfig.clientId ||
            priorConfig.tokenUrl !== validatedConfig.tokenUrl ||
            priorConfig.authorizationUrl !== validatedConfig.authorizationUrl ||
            priorConfig.scopes !== validatedConfig.scopes;

          if (clientChanged) {
            patch.encryptedOAuthTokens = null;
            patch.oauthExpiresAt = null;
          }
        } else if (!existing.encrypted_oauth_config) {
          return c.json(
            { error: "oauthConfig is required when switching to oauth2 auth." },
            400,
          );
        }
      }

      if (data.refreshTools) {
        const candidateRecord: McpServerRecord = {
          ...existing,
          url: patch.url ?? existing.url,
          transport_type: patch.transportType ?? existing.transport_type,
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

        const discovered = await discoverRemoteMcpForRecord({
          db: c.env.DB,
          record: candidateRecord,
          encryptionKey: c.env.ENCRYPTION_KEY,
        });
        patch.transportType = discovered.resolvedTransport;
        patch.toolsCache = discovered.tools;
      }

      const finalAlias = patch.newAlias ?? alias;
      const updated = await updateMcpServerMeta(c.env.DB, alias, patch);
      if (!updated) {
        return c.json(
          { error: `No updatable fields provided for '${alias}'.` },
          400,
        );
      }

      const server = await getPublicServerByAlias(c.env.DB, finalAlias);
      return c.json({ server });
    } catch (error) {
      const safeMsg = getSafeError(error, secretsToRedact);
      const isValidation =
        safeMsg.startsWith("Invalid ") ||
        safeMsg.startsWith("Blocked ") ||
        safeMsg.startsWith("Unsupported ") ||
        safeMsg.startsWith("OAuth 2.0");
      return c.json({ error: safeMsg }, isValidation ? 400 : 502);
    }
  });

  // 5) POST /api/admin/servers/:alias/test
  router.post("/api/admin/servers/:alias/test", async (c) => {
    const rawIdentifier = c.req.param("alias");
    const existing = await resolveMcpServerByIdentifier(
      c.env.DB,
      rawIdentifier,
    );
    if (!existing) {
      return c.json({ error: `MCP server '${rawIdentifier}' not found.` }, 404);
    }

    const alias = existing.alias;

    try {
      const discovered = await discoverRemoteMcpForRecord({
        db: c.env.DB,
        record: existing,
        encryptionKey: c.env.ENCRYPTION_KEY,
      });

      await updateMcpServerMeta(c.env.DB, alias, {
        toolsCache: discovered.tools,
        transportType: discovered.resolvedTransport,
      });

      const server = await getPublicServerByAlias(c.env.DB, alias);
      return c.json({
        ok: true,
        server,
        resolvedTransport: discovered.resolvedTransport,
        toolCount: discovered.tools.length,
      });
    } catch (error) {
      const safeMsg = getSafeError(error, [
        c.env.SECRET_SLUG,
        c.env.ENCRYPTION_KEY,
        c.env.ADMIN_PASSWORD,
      ]);
      const needsConsent = safeMsg.includes("authorization required or expired");
      return c.json({ error: safeMsg }, needsConsent ? 400 : 502);
    }
  });

  // 6) DELETE /api/admin/servers/:alias
  router.delete("/api/admin/servers/:alias", async (c) => {
    const rawIdentifier = c.req.param("alias");
    const existing = await resolveMcpServerByIdentifier(
      c.env.DB,
      rawIdentifier,
    );
    if (!existing) {
      return c.json({ error: `MCP server '${rawIdentifier}' not found.` }, 404);
    }
    const deleted = await deleteMcpServer(c.env.DB, existing.alias);
    if (!deleted) {
      return c.json({ error: `MCP server '${existing.alias}' not found.` }, 404);
    }
    return c.json({ deleted: true, alias: existing.alias });
  });

  // 7) POST /api/admin/servers/:alias/oauth/start
  router.post("/api/admin/servers/:alias/oauth/start", async (c) => {
    const alias = c.req.param("alias");
    const existing = await getMcpServerByAlias(c.env.DB, alias);
    if (!existing) {
      return c.json({ error: `MCP server '${alias}' not found.` }, 404);
    }
    if (existing.auth_type !== "oauth2" || !existing.encrypted_oauth_config) {
      return c.json(
        { error: `MCP server '${alias}' is not configured for OAuth 2.0.` },
        400,
      );
    }

    const secretsToRedact: Array<string | undefined | null> = [
      c.env.SECRET_SLUG,
      c.env.ENCRYPTION_KEY,
      c.env.ADMIN_PASSWORD,
    ];

    try {
      const encryptionKey = requireEncryptionKey(c.env);
      const configJson = await decryptSecret(
        existing.encrypted_oauth_config,
        encryptionKey,
      );
      const config = validateOAuthConfig(JSON.parse(configJson) as OAuth2Config);
      if (config.clientSecret) {
        secretsToRedact.push(config.clientSecret);
      }

      if (config.grantType === "client_credentials") {
        const bundle = await fetchClientCredentialsToken(config);
        secretsToRedact.push(bundle.accessToken, bundle.refreshToken);
        const encryptedTokens = await encryptSecret(
          JSON.stringify(bundle),
          encryptionKey,
        );
        await updateOAuthTokens(
          c.env.DB,
          alias,
          encryptedTokens,
          bundle.expiresAt ?? null,
        );

        let toolError: string | null = null;
        try {
          const bearerHeader = `${bundle.tokenType?.trim() || "Bearer"} ${bundle.accessToken}`;
          secretsToRedact.push(bearerHeader);
          const discovered = await discoverRemoteMcp(
            existing.url,
            bearerHeader,
            existing.transport_type,
          );
          await updateMcpServerMeta(c.env.DB, alias, {
            toolsCache: discovered.tools,
            transportType: discovered.resolvedTransport,
          });
        } catch (err) {
          toolError = getSafeError(err, secretsToRedact);
        }

        const server = await getPublicServerByAlias(c.env.DB, alias);
        return c.json({
          mode: "client_credentials",
          authorized: true,
          server,
          toolSyncWarning: toolError,
        });
      }

      const { state, codeVerifier, codeChallenge } = await generatePkcePair();
      const redirectUri = resolveCallbackRedirectUri(c);
      const { authorizeUrl, expiresAt } = buildAuthorizationUrl({
        config,
        redirectUri,
        state,
        codeChallenge,
      });

      await saveOAuthState(c.env.DB, {
        state,
        alias,
        code_verifier: codeVerifier,
        redirect_uri: redirectUri,
        expires_at: expiresAt,
      });

      return c.json({
        mode: "authorization_code",
        authorizeUrl,
        expiresAt,
        redirectUri,
      });
    } catch (error) {
      const safeMsg = getSafeError(error, secretsToRedact);
      return c.json({ error: safeMsg }, 502);
    }
  });

  // 8) GET /api/oauth/callback
  router.get("/api/oauth/callback", async (c) => {
    const htmlSecurityCsp =
      "default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; base-uri 'none'; form-action 'none'";
    const sendHtml = (
      status: 200 | 400 | 401 | 404 | 502 | 503,
      params: { ok: boolean; title: string; message: string; alias?: string },
    ): Response => {
      c.header("Content-Security-Policy", htmlSecurityCsp);
      return c.html(renderOAuthCallbackHtml(params), status);
    };

    const session = await getAuthenticatedSession(c);
    if (!session) {
      return sendHtml(401, {
        ok: false,
        title: "Admin Sign-In Required",
        message:
          "Please sign in to the mcp-nexus Control Panel (/admin) in this browser before completing OAuth authorization.",
      });
    }

    if (!c.env?.DB) {
      return sendHtml(503, {
        ok: false,
        title: "Database Binding Unavailable",
        message: UNBOUND_DB_MESSAGE,
      });
    }

    const stateParam = c.req.query("state")?.trim() ?? "";
    if (!stateParam) {
      return sendHtml(400, {
        ok: false,
        title: "Missing OAuth State",
        message:
          "The OAuth provider callback did not include a state token. Return to the Control Panel and restart authorization.",
      });
    }

    const oauthState = await consumeOAuthState(c.env.DB, stateParam);
    if (!oauthState) {
      return sendHtml(400, {
        ok: false,
        title: "Invalid or Expired OAuth State",
        message:
          "This OAuth authorization session has expired or was already used. Return to the Control Panel and restart authorization.",
      });
    }

    const providerError = c.req.query("error")?.trim();
    const providerErrorDesc = c.req.query("error_description")?.trim();
    if (providerError) {
      const combined = providerErrorDesc
        ? `${providerError}: ${providerErrorDesc}`
        : providerError;
      const safeDetail = redactSensitiveText(combined, [
        c.env.SECRET_SLUG,
        c.env.ENCRYPTION_KEY,
        c.env.ADMIN_PASSWORD,
      ]);
      return sendHtml(400, {
        ok: false,
        alias: oauthState.alias,
        title: `OAuth Denied (${oauthState.alias})`,
        message: `The remote OAuth provider did not grant access: ${safeDetail}`,
      });
    }

    const code = c.req.query("code")?.trim();
    if (!code) {
      return sendHtml(400, {
        ok: false,
        alias: oauthState.alias,
        title: `Missing Authorization Code (${oauthState.alias})`,
        message:
          "The OAuth provider callback did not return an authorization code.",
      });
    }

    const existing = await getMcpServerByAlias(c.env.DB, oauthState.alias);
    if (!existing || !existing.encrypted_oauth_config) {
      return sendHtml(404, {
        ok: false,
        alias: oauthState.alias,
        title: "MCP Server Not Found",
        message: `MCP server '${oauthState.alias}' no longer exists or has no OAuth configuration.`,
      });
    }

    const secretsToRedact: Array<string | undefined | null> = [
      c.env.SECRET_SLUG,
      c.env.ENCRYPTION_KEY,
      c.env.ADMIN_PASSWORD,
      code,
    ];

    try {
      const encryptionKey = requireEncryptionKey(c.env);
      const configJson = await decryptSecret(
        existing.encrypted_oauth_config,
        encryptionKey,
      );
      const config = validateOAuthConfig(JSON.parse(configJson) as OAuth2Config);
      if (config.clientSecret) {
        secretsToRedact.push(config.clientSecret);
      }

      const tokenBundle = await exchangeAuthorizationCode({
        config,
        code,
        redirectUri: oauthState.redirect_uri,
        codeVerifier: oauthState.code_verifier,
      });
      secretsToRedact.push(tokenBundle.accessToken, tokenBundle.refreshToken);

      const encryptedTokens = await encryptSecret(
        JSON.stringify(tokenBundle),
        encryptionKey,
      );
      await updateOAuthTokens(
        c.env.DB,
        existing.alias,
        encryptedTokens,
        tokenBundle.expiresAt ?? null,
      );

      let syncNote = "";
      try {
        const bearerHeader = `${tokenBundle.tokenType?.trim() || "Bearer"} ${tokenBundle.accessToken}`;
        secretsToRedact.push(bearerHeader);
        const discovered = await discoverRemoteMcp(
          existing.url,
          bearerHeader,
          existing.transport_type,
        );
        await updateMcpServerMeta(c.env.DB, existing.alias, {
          toolsCache: discovered.tools,
          transportType: discovered.resolvedTransport,
        });
        syncNote = ` Synced ${discovered.tools.length} tool(s).`;
      } catch (probeError) {
        syncNote = ` Tokens were saved, but initial tool sync reported: ${getSafeError(probeError, secretsToRedact)}`;
      }

      return sendHtml(200, {
        ok: true,
        alias: existing.alias,
        title: `Connected '${existing.alias}' via OAuth 2.0`,
        message: `Authorization completed and tokens were encrypted at rest.${syncNote}`,
      });
    } catch (error) {
      return sendHtml(502, {
        ok: false,
        alias: oauthState.alias,
        title: `OAuth Exchange Failed (${oauthState.alias})`,
        message: getSafeError(error, secretsToRedact),
      });
    }
  });

  // 9) GET /api/admin/logs
  router.get("/api/admin/logs", async (c) => {
    const alias = c.req.query("alias")?.trim() || undefined;
    const agent = c.req.query("agent")?.trim() || undefined;
    const rawLimit = c.req.query("limit");
    let limit = 50;
    if (rawLimit !== undefined) {
      const parsed = Number.parseInt(rawLimit, 10);
      if (!Number.isFinite(parsed) || parsed < 1) {
        return c.json({ error: "Invalid limit parameter." }, 400);
      }
      limit = Math.min(200, parsed);
    }

    const logs = await listExecutionLogs(c.env.DB, { alias, agent, limit });
    return c.json({ logs });
  });

  // 10) GET /api/admin/r2
  router.get("/api/admin/r2", async (c) => {
    if (!c.env?.STORAGE) {
      return c.json(
        {
          error: UNBOUND_R2_MESSAGE,
          code: "UNBOUND_R2",
        },
        503,
      );
    }

    const key = c.req.query("key")?.trim() ?? "";
    if (!key) {
      return c.json({ error: "R2 object key query parameter is required." }, 400);
    }

    const rawOffset = c.req.query("offset");
    const rawLimit = c.req.query("limit");
    const offset =
      rawOffset !== undefined ? Number.parseInt(rawOffset, 10) : 0;
    const limit =
      rawLimit !== undefined ? Number.parseInt(rawLimit, 10) : 12000;

    if (!Number.isFinite(offset) || offset < 0) {
      return c.json({ error: "Invalid offset parameter." }, 400);
    }
    if (!Number.isFinite(limit) || limit < 1) {
      return c.json({ error: "Invalid limit parameter." }, 400);
    }

    try {
      const chunk = await readR2Output(c.env.STORAGE, key, offset, limit);
      return c.json({ chunk });
    } catch (error) {
      const safeMsg = getSafeError(error, [
        c.env.SECRET_SLUG,
        c.env.ENCRYPTION_KEY,
        c.env.ADMIN_PASSWORD,
      ]);
      const isNotFound = safeMsg.includes("not found");
      return c.json({ error: safeMsg }, isNotFound ? 404 : 400);
    }
  });

  // 11) Group Identity CRUD (/api/admin/groups*)
  router.get("/api/admin/groups", async (c) => {
    const groups = await listGroups(c.env.DB);
    return c.json({ groups });
  });

  router.post("/api/admin/groups", async (c) => {
    let body: unknown;
    try {
      body = await c.req.json();
    } catch {
      return c.json({ error: "Invalid JSON request body." }, 400);
    }

    const parsed = createGroupSchema.safeParse(body);
    if (!parsed.success) {
      return c.json(
        {
          error: "Validation failed",
          details: parsed.error.issues.map((i) => i.message),
        },
        400,
      );
    }

    try {
      const normalizedName = normalizeGroupName(parsed.data.name);
      const existingGroup = await getMcpGroup(c.env.DB, normalizedName);
      const group = await upsertMcpGroup(c.env.DB, {
        name: normalizedName,
        description: parsed.data.description,
        aiInstruction: parsed.data.aiInstruction,
      });
      const groups = await listGroups(c.env.DB);
      return c.json({ group, groups }, existingGroup ? 200 : 201);
    } catch (error) {
      const safeMsg = getSafeError(error, [
        c.env.SECRET_SLUG,
        c.env.ENCRYPTION_KEY,
        c.env.ADMIN_PASSWORD,
      ]);
      if (isSchemaMigrationPendingError(safeMsg)) {
        return c.json(
          { error: safeMsg, code: "SCHEMA_MIGRATION_PENDING" },
          503,
        );
      }
      return c.json({ error: safeMsg }, 400);
    }
  });

  router.patch("/api/admin/groups/:name", async (c) => {
    let rawName = c.req.param("name");
    try {
      rawName = decodeURIComponent(rawName);
    } catch {
      return c.json({ error: "Invalid group name encoding." }, 400);
    }

    let targetName: string;
    try {
      targetName = normalizeGroupName(rawName);
    } catch (error) {
      return c.json(
        {
          error: error instanceof Error ? error.message : "Invalid group name.",
        },
        400,
      );
    }

    let body: unknown;
    try {
      body = await c.req.json();
    } catch {
      return c.json({ error: "Invalid JSON request body." }, 400);
    }

    const parsed = updateGroupSchema.safeParse(body);
    if (!parsed.success) {
      return c.json(
        {
          error: "Validation failed",
          details: parsed.error.issues.map((i) => i.message),
        },
        400,
      );
    }

    try {
      const [existingMeta, memberServers, allGroups] = await Promise.all([
        getMcpGroup(c.env.DB, targetName),
        listMcpServers(c.env.DB, { group: targetName }),
        listGroups(c.env.DB),
      ]);

      if (!existingMeta && memberServers.length === 0) {
        return c.json({ error: `Group '${targetName}' not found.` }, 404);
      }

      const nextName =
        parsed.data.newName !== undefined
          ? normalizeGroupName(parsed.data.newName)
          : targetName;

      if (nextName !== targetName) {
        if (targetName === DEFAULT_GROUP_NAME) {
          return c.json(
            { error: "The default 'General' group cannot be renamed." },
            400,
          );
        }
        const hasConflict = allGroups.some(
          (grp) => grp.name.toLowerCase() === nextName.toLowerCase(),
        );
        if (hasConflict) {
          return c.json(
            {
              error: `Cannot rename '${targetName}' to '${nextName}': group '${nextName}' already exists.`,
            },
            409,
          );
        }
      }

      const group = await upsertMcpGroup(c.env.DB, {
        name: targetName,
        newName: nextName,
        description: parsed.data.description,
        aiInstruction: parsed.data.aiInstruction,
      });
      const groups = await listGroups(c.env.DB);
      return c.json({ group, groups });
    } catch (error) {
      const safeMsg = getSafeError(error, [
        c.env.SECRET_SLUG,
        c.env.ENCRYPTION_KEY,
        c.env.ADMIN_PASSWORD,
      ]);
      if (isSchemaMigrationPendingError(safeMsg)) {
        return c.json(
          { error: safeMsg, code: "SCHEMA_MIGRATION_PENDING" },
          503,
        );
      }
      if (safeMsg.includes("already exists")) {
        return c.json({ error: safeMsg }, 409);
      }
      return c.json({ error: safeMsg }, 400);
    }
  });

  router.delete("/api/admin/groups/:name", async (c) => {
    let rawName = c.req.param("name");
    try {
      rawName = decodeURIComponent(rawName);
    } catch {
      return c.json({ error: "Invalid group name encoding." }, 400);
    }

    let targetName: string;
    try {
      targetName = normalizeGroupName(rawName);
    } catch (error) {
      return c.json(
        {
          error: error instanceof Error ? error.message : "Invalid group name.",
        },
        400,
      );
    }

    if (targetName === DEFAULT_GROUP_NAME) {
      return c.json(
        { error: "The default 'General' group cannot be deleted." },
        400,
      );
    }

    try {
      const result = await deleteMcpGroup(c.env.DB, targetName);
      if (!result.deleted) {
        return c.json({ error: `Group '${targetName}' not found.` }, 404);
      }
      const groups = await listGroups(c.env.DB);
      return c.json({
        deleted: true,
        name: targetName,
        reassignedCount: result.reassignedCount,
        groups,
      });
    } catch (error) {
      const safeMsg = getSafeError(error, [
        c.env.SECRET_SLUG,
        c.env.ENCRYPTION_KEY,
        c.env.ADMIN_PASSWORD,
      ]);
      if (isSchemaMigrationPendingError(safeMsg)) {
        return c.json(
          { error: safeMsg, code: "SCHEMA_MIGRATION_PENDING" },
          503,
        );
      }
      return c.json({ error: safeMsg }, 400);
    }
  });

  // 12) Master AI Entry Instructions (/api/admin/instructions)
  router.get("/api/admin/instructions", async (c) => {
    const setting = await getGatewaySetting(
      c.env.DB,
      MASTER_AI_INSTRUCTION_KEY,
    );
    return c.json({
      masterInstruction: setting?.value ?? "",
      updatedAt: setting?.updated_at ?? null,
    });
  });

  router.put("/api/admin/instructions", async (c) => {
    let body: unknown;
    try {
      body = await c.req.json();
    } catch {
      return c.json({ error: "Invalid JSON request body." }, 400);
    }

    const parsed = updateInstructionsSchema.safeParse(body);
    if (!parsed.success) {
      return c.json(
        {
          error: "Validation failed",
          details: parsed.error.issues.map((i) => i.message),
        },
        400,
      );
    }

    try {
      const saved = await setGatewaySetting(
        c.env.DB,
        MASTER_AI_INSTRUCTION_KEY,
        parsed.data.masterInstruction,
      );
      return c.json({
        ok: true,
        masterInstruction: saved.value,
        updatedAt: saved.updated_at,
      });
    } catch (error) {
      const safeMsg = getSafeError(error, [
        c.env.SECRET_SLUG,
        c.env.ENCRYPTION_KEY,
        c.env.ADMIN_PASSWORD,
      ]);
      if (isSchemaMigrationPendingError(safeMsg)) {
        return c.json(
          { error: safeMsg, code: "SCHEMA_MIGRATION_PENDING" },
          503,
        );
      }
      return c.json({ error: safeMsg }, 500);
    }
  });

  return router;
}
