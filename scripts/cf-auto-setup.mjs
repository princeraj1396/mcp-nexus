// Idempotent Cloudflare Pages D1/R2 provisioner, schema migrator & secret-preserving sync

import { randomBytes } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";

const CLOUDFLARE_API_BASE = "https://api.cloudflare.com/client/v4";
export const DEFAULT_COMPATIBILITY_DATE = "2025-03-01";
export const REQUIRED_COMPATIBILITY_FLAG = "nodejs_compat";

const REQUIRED_MCP_SERVER_COLUMNS = [
  {
    name: "group_name",
    sql: "ALTER TABLE mcp_servers ADD COLUMN group_name TEXT NOT NULL DEFAULT 'General';",
  },
  {
    name: "description",
    sql: "ALTER TABLE mcp_servers ADD COLUMN description TEXT NOT NULL DEFAULT '';",
  },
  {
    name: "auth_type",
    sql: "ALTER TABLE mcp_servers ADD COLUMN auth_type TEXT NOT NULL DEFAULT 'none';",
  },
  {
    name: "encrypted_oauth_config",
    sql: "ALTER TABLE mcp_servers ADD COLUMN encrypted_oauth_config TEXT;",
  },
  {
    name: "encrypted_oauth_tokens",
    sql: "ALTER TABLE mcp_servers ADD COLUMN encrypted_oauth_tokens TEXT;",
  },
  {
    name: "oauth_expires_at",
    sql: "ALTER TABLE mcp_servers ADD COLUMN oauth_expires_at TEXT;",
  },
  {
    name: "short_id",
    sql: "ALTER TABLE mcp_servers ADD COLUMN short_id TEXT;",
  },
  {
    name: "ai_instruction",
    sql: "ALTER TABLE mcp_servers ADD COLUMN ai_instruction TEXT NOT NULL DEFAULT '';",
  },
];

const REQUIRED_EXECUTION_LOG_COLUMNS = [
  {
    name: "agent_name",
    sql: "ALTER TABLE execution_logs ADD COLUMN agent_name TEXT NOT NULL DEFAULT '';",
  },
];

function redactToken(message, token) {
  if (!token) return message;
  return message.split(token).join("[REDACTED]");
}

function generateSecretSlug() {
  return randomBytes(16).toString("hex");
}

function generateEncryptionKey() {
  return randomBytes(32).toString("base64url");
}

export function inferProjectNameFromUrl(rawUrl) {
  if (!rawUrl) return null;
  try {
    const hostname = new URL(rawUrl).hostname.toLowerCase();
    if (!hostname) return null;
    const labels = hostname.split(".").filter(Boolean);
    if (hostname.endsWith(".pages.dev")) {
      // Production: <project>.pages.dev (3 labels) -> labels[0]
      // Preview:    <hash>.<project>.pages.dev (4+ labels) -> labels[labels.length - 3]
      if (labels.length === 3) {
        return labels[0];
      }
      if (labels.length >= 4) {
        return labels[labels.length - 3];
      }
      return null;
    }
    return null;
  } catch {
    return null;
  }
}

async function readWranglerWorkerName(cwd) {
  try {
    const raw = await readFile(path.resolve(cwd, "wrangler.toml"), "utf8");
    const match = raw.match(/^\s*name\s*=\s*"([^"]+)"/m);
    return match?.[1]?.trim() || null;
  } catch {
    return null;
  }
}

export async function resolvePagesProjectName({ env = process.env, cwd = process.cwd() } = {}) {
  return (
    env.CF_PAGES_PROJECT?.trim() ||
    inferProjectNameFromUrl(env.CF_PAGES_URL?.trim()) ||
    (await readWranglerWorkerName(cwd)) ||
    "mcp-nexus"
  );
}

/**
 * Splits schema.sql into individual DDL statements cleanly.
 */
export function splitSqlStatements(sqlText) {
  const withoutComments = sqlText
    .split(/\r?\n/)
    .map((line) => (line.trimStart().startsWith("--") ? "" : line))
    .join("\n");

  return withoutComments
    .split(";")
    .map((stmt) => stmt.trim())
    .filter((stmt) => stmt.length > 0)
    .map((stmt) => `${stmt};`);
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function createCfClient({ apiToken, accountId, fetchImpl, retryDelayMs = 500 }) {
  const baseAccountUrl = `${CLOUDFLARE_API_BASE}/accounts/${encodeURIComponent(accountId)}`;

  async function request(method, relativePath, body, { allowNotFound = false } = {}) {
    const url = `${baseAccountUrl}${relativePath}`;
    let lastError;

    for (let attempt = 0; attempt < 2; attempt++) {
      const headers = {
        Authorization: `Bearer ${apiToken}`,
      };
      if (body !== undefined) {
        headers["Content-Type"] = "application/json";
      }

      const response = await fetchImpl(url, {
        method,
        headers,
        body: body !== undefined ? JSON.stringify(body) : undefined,
      });

      if (allowNotFound && response.status === 404) {
        return { status: 404, ok: false, data: null };
      }

      if ((response.status === 429 || response.status >= 500) && attempt === 0) {
        const retryAfterSec = Number.parseInt(
          response.headers.get("retry-after") ?? "",
          10,
        );
        const delay =
          Number.isFinite(retryAfterSec) && retryAfterSec > 0
            ? Math.min(retryAfterSec * 1000, 3000)
            : retryDelayMs;
        if (delay > 0) {
          await sleep(delay);
        }
        continue;
      }

      let parsed = null;
      const text = await response.text();
      if (text) {
        try {
          parsed = JSON.parse(text);
        } catch {
          parsed = null;
        }
      }

      if (response.ok && (parsed === null || parsed.success !== false)) {
        return { status: response.status, ok: true, data: parsed };
      }

      const cfErrors = Array.isArray(parsed?.errors)
        ? parsed.errors.map((e) => `${e.code ?? response.status}: ${e.message}`).join("; ")
        : text.slice(0, 200) || response.statusText;

      const safeDetail = redactToken(cfErrors, apiToken);
      if (response.status === 401 || response.status === 403) {
        throw new Error(
          `Cloudflare API authorization failed (${response.status}) on ${method} ${relativePath}. Ensure CLOUDFLARE_API_TOKEN has D1:Edit, Workers R2 Storage:Edit, and Cloudflare Pages:Edit permissions. Details: ${safeDetail}`,
        );
      }

      lastError = new Error(
        `Cloudflare API error (${response.status}) on ${method} ${relativePath}: ${safeDetail}`,
      );
      lastError.status = response.status;
      lastError.cfData = parsed;
      throw lastError;
    }

    throw lastError;
  }

  return { request };
}

async function ensureD1Database(client, d1Name) {
  let page = 1;
  while (true) {
    const listRes = await client.request(
      "GET",
      `/d1/database?name=${encodeURIComponent(d1Name)}&per_page=100&page=${page}`,
    );
    const existingList = Array.isArray(listRes.data?.result)
      ? listRes.data.result
      : [];
    const exact = existingList.find((db) => db && db.name === d1Name && db.uuid);

    if (exact) {
      return { uuid: exact.uuid, name: exact.name, created: false };
    }

    const totalPages = Number(listRes.data?.result_info?.total_pages ?? 1);
    if (
      !Number.isFinite(totalPages) ||
      page >= totalPages ||
      existingList.length === 0
    ) {
      break;
    }
    page++;
  }

  const createRes = await client.request("POST", "/d1/database", {
    name: d1Name,
  });
  const created = createRes.data?.result;
  if (!created?.uuid) {
    throw new Error(
      `Failed to resolve UUID after creating D1 database '${d1Name}'.`,
    );
  }
  return { uuid: created.uuid, name: created.name ?? d1Name, created: true };
}

async function applyD1Schema(client, dbUuid, cwd) {
  const schemaPath = path.resolve(cwd, "schema.sql");
  const schemaSql = await readFile(schemaPath, "utf8");
  const statements = splitSqlStatements(schemaSql);
  const isIndexStatement = (sql) => /^\s*CREATE\s+(?:UNIQUE\s+)?INDEX\b/i.test(sql);
  const tableStatements = statements.filter((sql) => !isIndexStatement(sql));
  const indexStatements = statements.filter((sql) => isIndexStatement(sql));

  // 1) Create tables first (safe no-op on existing legacy databases)
  for (const sql of tableStatements) {
    await client.request(
      "POST",
      `/d1/database/${encodeURIComponent(dbUuid)}/query`,
      { sql },
    );
  }

  // 2) Upgrade missing columns on existing tables BEFORE creating any indexes
  const pragmaRes = await client.request(
    "POST",
    `/d1/database/${encodeURIComponent(dbUuid)}/query`,
    { sql: "PRAGMA table_info(mcp_servers);" },
  );

  const pragmaResult = Array.isArray(pragmaRes.data?.result)
    ? pragmaRes.data.result[0]?.results
    : pragmaRes.data?.result?.results;
  const existingCols = new Set(
    Array.isArray(pragmaResult)
      ? pragmaResult.map((col) => String(col.name ?? "")).filter(Boolean)
      : [],
  );

  let upgradedColumns = 0;
  if (existingCols.size > 0) {
    for (const col of REQUIRED_MCP_SERVER_COLUMNS) {
      if (!existingCols.has(col.name)) {
        await client.request(
          "POST",
          `/d1/database/${encodeURIComponent(dbUuid)}/query`,
          { sql: col.sql },
        );
        upgradedColumns++;
      }
    }
  }

  const logsPragmaRes = await client.request(
    "POST",
    `/d1/database/${encodeURIComponent(dbUuid)}/query`,
    { sql: "PRAGMA table_info(execution_logs);" },
  );

  const logsPragmaResult = Array.isArray(logsPragmaRes.data?.result)
    ? logsPragmaRes.data.result[0]?.results
    : logsPragmaRes.data?.result?.results;
  const existingLogCols = new Set(
    Array.isArray(logsPragmaResult)
      ? logsPragmaResult.map((col) => String(col.name ?? "")).filter(Boolean)
      : [],
  );

  if (existingLogCols.size > 0) {
    for (const col of REQUIRED_EXECUTION_LOG_COLUMNS) {
      if (!existingLogCols.has(col.name)) {
        await client.request(
          "POST",
          `/d1/database/${encodeURIComponent(dbUuid)}/query`,
          { sql: col.sql },
        );
        upgradedColumns++;
      }
    }
  }

  // 3) Create indexes strictly after all missing columns are guaranteed to exist
  const executedIndexes = new Set();
  const runIndexOnce = async (rawSql) => {
    const normalizedSql = rawSql.replace(/\s+/g, " ").trim();
    if (!normalizedSql || executedIndexes.has(normalizedSql)) {
      return;
    }
    executedIndexes.add(normalizedSql);
    await client.request(
      "POST",
      `/d1/database/${encodeURIComponent(dbUuid)}/query`,
      { sql: normalizedSql },
    );
  };

  for (const sql of indexStatements) {
    await runIndexOnce(sql);
  }

  if (existingCols.size > 0) {
    await runIndexOnce(
      "CREATE INDEX IF NOT EXISTS idx_mcp_servers_group ON mcp_servers (group_name);",
    );
    await runIndexOnce(
      "CREATE UNIQUE INDEX IF NOT EXISTS idx_mcp_servers_short_id ON mcp_servers (short_id);",
    );
  }

  if (existingLogCols.size > 0) {
    await runIndexOnce(
      "CREATE INDEX IF NOT EXISTS idx_execution_logs_agent_name ON execution_logs (agent_name);",
    );
  }

  return { statementsCount: statements.length, upgradedColumns };
}

async function ensureR2Bucket(client, bucketName) {
  const checkRes = await client.request(
    "GET",
    `/r2/buckets/${encodeURIComponent(bucketName)}`,
    undefined,
    { allowNotFound: true },
  );

  if (checkRes.ok) {
    return { name: bucketName, created: false };
  }

  try {
    await client.request("POST", "/r2/buckets", { name: bucketName });
    return { name: bucketName, created: true };
  } catch (error) {
    if (error && typeof error === "object" && error.status === 409) {
      const recheck = await client.request(
        "GET",
        `/r2/buckets/${encodeURIComponent(bucketName)}`,
        undefined,
        { allowNotFound: true },
      );
      if (recheck.ok) {
        return { name: bucketName, created: false };
      }
      throw new Error(
        `R2 bucket '${bucketName}' already exists on another Cloudflare account or is unavailable (409). Set CF_R2_BUCKET_NAME to a globally unique bucket name.`,
      );
    }
    throw error;
  }
}

async function syncPagesProject(client, {
  projectName,
  productionBranch,
  dbUuid,
  bucketName,
  env,
}) {
  let projectRes = await client.request(
    "GET",
    `/pages/projects/${encodeURIComponent(projectName)}`,
    undefined,
    { allowNotFound: true },
  );

  let projectCreated = false;
  if (!projectRes.ok) {
    projectRes = await client.request("POST", "/pages/projects", {
      name: projectName,
      production_branch: productionBranch,
    });
    projectCreated = true;
  }

  const project = projectRes.data?.result ?? {};
  const configs = project.deployment_configs ?? {};

  const suppliedEncKey = env.ENCRYPTION_KEY?.trim() || "";
  const prodVars = configs.production?.env_vars ?? {};
  const previewVars = configs.preview?.env_vars ?? {};
  const prodHasEnc = Object.prototype.hasOwnProperty.call(prodVars, "ENCRYPTION_KEY");
  const previewHasEnc = Object.prototype.hasOwnProperty.call(previewVars, "ENCRYPTION_KEY");
  const prodD1Id = configs.production?.d1_databases?.DB?.id ?? dbUuid;
  const previewD1Id = configs.preview?.d1_databases?.DB?.id ?? dbUuid;

  if (
    prodHasEnc !== previewHasEnc &&
    !suppliedEncKey &&
    prodD1Id === dbUuid &&
    previewD1Id === dbUuid
  ) {
    const presentEnv = prodHasEnc ? "production" : "preview";
    const missingEnv = prodHasEnc ? "preview" : "production";
    throw new Error(
      `Cross-environment ENCRYPTION_KEY mismatch risk: 'ENCRYPTION_KEY' already exists in '${presentEnv}' (redacted by Cloudflare API) but is missing in '${missingEnv}' while sharing D1 database '${dbUuid}'. Set the existing ENCRYPTION_KEY in build env or configure it in Cloudflare Pages '${missingEnv}' Settings -> Environment variables.`,
    );
  }

  const sharedSecretSlug = env.SECRET_SLUG?.trim() || generateSecretSlug();
  const sharedEncryptionKey = suppliedEncKey || generateEncryptionKey();
  const suppliedAdminUser = env.ADMIN_USERNAME?.trim() || "admin";
  const suppliedAdminPassword = env.ADMIN_PASSWORD?.trim() || "";

  const patchConfigs = {};
  const addedKeys = new Set();
  let needsPatch = false;

  for (const targetEnv of ["production", "preview"]) {
    const current = configs[targetEnv] ?? {};
    const existingD1 = current.d1_databases ?? {};
    const existingR2 = current.r2_buckets ?? {};
    const existingVars = current.env_vars ?? {};
    const existingCompatDate =
      typeof current.compatibility_date === "string"
        ? current.compatibility_date.trim()
        : "";
    const existingCompatFlags = Array.isArray(current.compatibility_flags)
      ? current.compatibility_flags
          .map((flag) => String(flag).trim())
          .filter(Boolean)
      : [];

    const envPatch = {};
    let envChanged = false;

    if (!existingCompatDate) {
      envPatch.compatibility_date = DEFAULT_COMPATIBILITY_DATE;
      envChanged = true;
    }

    if (!existingCompatFlags.includes(REQUIRED_COMPATIBILITY_FLAG)) {
      envPatch.compatibility_flags = [
        ...existingCompatFlags,
        REQUIRED_COMPATIBILITY_FLAG,
      ];
      envChanged = true;
    }

    if (existingD1.DB?.id !== dbUuid) {
      envPatch.d1_databases = {
        ...existingD1,
        DB: { id: dbUuid },
      };
      envChanged = true;
    }

    if (existingR2.STORAGE?.name !== bucketName) {
      envPatch.r2_buckets = {
        ...existingR2,
        STORAGE: { name: bucketName },
      };
      envChanged = true;
    }

    const varsPatch = {};
    let varsChanged = false;

    // Non-overwrite rule: only populate missing keys; preserve all existing credentials/secrets
    if (!Object.prototype.hasOwnProperty.call(existingVars, "SECRET_SLUG")) {
      varsPatch.SECRET_SLUG = {
        type: "secret_text",
        value: sharedSecretSlug,
      };
      addedKeys.add("SECRET_SLUG");
      varsChanged = true;
    }

    if (!Object.prototype.hasOwnProperty.call(existingVars, "ENCRYPTION_KEY")) {
      varsPatch.ENCRYPTION_KEY = {
        type: "secret_text",
        value: sharedEncryptionKey,
      };
      addedKeys.add("ENCRYPTION_KEY");
      varsChanged = true;
    }

    if (
      suppliedAdminPassword &&
      !Object.prototype.hasOwnProperty.call(existingVars, "ADMIN_PASSWORD")
    ) {
      varsPatch.ADMIN_PASSWORD = {
        type: "secret_text",
        value: suppliedAdminPassword,
      };
      addedKeys.add("ADMIN_PASSWORD");
      varsChanged = true;

      if (!Object.prototype.hasOwnProperty.call(existingVars, "ADMIN_USERNAME")) {
        varsPatch.ADMIN_USERNAME = {
          type: "plain_text",
          value: suppliedAdminUser,
        };
        addedKeys.add("ADMIN_USERNAME");
      }
    } else if (
      !Object.prototype.hasOwnProperty.call(existingVars, "ADMIN_PASSWORD") &&
      !Object.prototype.hasOwnProperty.call(existingVars, "ALLOW_ADMIN_SETUP")
    ) {
      varsPatch.ALLOW_ADMIN_SETUP = {
        type: "plain_text",
        value: "true",
      };
      addedKeys.add("ALLOW_ADMIN_SETUP");
      varsChanged = true;

      if (!Object.prototype.hasOwnProperty.call(existingVars, "ADMIN_USERNAME")) {
        varsPatch.ADMIN_USERNAME = {
          type: "plain_text",
          value: suppliedAdminUser,
        };
        addedKeys.add("ADMIN_USERNAME");
      }
    }

    if (varsChanged) {
      envPatch.env_vars = varsPatch;
      envChanged = true;
    }

    if (envChanged) {
      patchConfigs[targetEnv] = envPatch;
      needsPatch = true;
    }
  }

  if (needsPatch) {
    await client.request(
      "PATCH",
      `/pages/projects/${encodeURIComponent(projectName)}`,
      { deployment_configs: patchConfigs },
    );
  }

  return {
    projectName,
    projectCreated,
    patched: needsPatch,
    addedKeys: Array.from(addedKeys),
  };
}

async function writeWranglerPagesToml(cwd, { projectName, d1Name, dbUuid, bucketName }) {
  const outPath = path.resolve(cwd, "wrangler.pages.toml");
  const content = [
    "# Auto-generated by scripts/cf-auto-setup.mjs for Cloudflare Pages (git-ignored, secret-free)",
    `name = ${JSON.stringify(projectName)}`,
    'compatibility_date = "2025-03-01"',
    'compatibility_flags = ["nodejs_compat"]',
    'pages_build_output_dir = "dist"',
    "",
    "[[d1_databases]]",
    'binding = "DB"',
    `database_name = ${JSON.stringify(d1Name)}`,
    `database_id = ${JSON.stringify(dbUuid)}`,
    "",
    "[[r2_buckets]]",
    'binding = "STORAGE"',
    `bucket_name = ${JSON.stringify(bucketName)}`,
    "",
  ].join("\n");

  await writeFile(outPath, content, "utf8");
  return outPath;
}

export async function runCloudflareAutoSetup(options = {}) {
  const env = options.env ?? process.env;
  const fetchImpl = options.fetchImpl ?? globalThis.fetch;
  const cwd = options.cwd ?? process.cwd();
  const logger = options.logger ?? console;
  const retryDelayMs = options.retryDelayMs ?? 500;

  const apiToken = env.CLOUDFLARE_API_TOKEN?.trim() || "";
  const accountId = env.CLOUDFLARE_ACCOUNT_ID?.trim() || "";

  if (!apiToken && !accountId) {
    logger.log(
      "[cf-auto-setup] CLOUDFLARE_API_TOKEN / CLOUDFLARE_ACCOUNT_ID not set; skipping remote provisioning.",
    );
    return { skipped: true, reason: "missing_credentials" };
  }

  if (!apiToken || !accountId) {
    const missing = !apiToken ? "CLOUDFLARE_API_TOKEN" : "CLOUDFLARE_ACCOUNT_ID";
    throw new Error(
      `[cf-auto-setup] Partial Cloudflare credentials: '${missing}' is missing. Set both CLOUDFLARE_API_TOKEN and CLOUDFLARE_ACCOUNT_ID.`,
    );
  }

  if (typeof fetchImpl !== "function") {
    throw new Error("[cf-auto-setup] Fetch API is unavailable in this runtime.");
  }

  const d1Name = env.CF_D1_DATABASE_NAME?.trim() || "mcp-nexus-db";
  const r2Name = env.CF_R2_BUCKET_NAME?.trim() || "mcp-nexus-storage";
  const projectName = await resolvePagesProjectName({ env, cwd });
  const productionBranch = env.CF_PAGES_BRANCH?.trim() || "main";

  const client = createCfClient({
    apiToken,
    accountId,
    fetchImpl,
    retryDelayMs,
  });

  const d1 = await ensureD1Database(client, d1Name);
  logger.log(
    `[cf-auto-setup] D1 '${d1.name}' ready (${d1.created ? "created" : "reused"}: ${d1.uuid}).`,
  );

  const schemaResult = await applyD1Schema(client, d1.uuid, cwd);
  logger.log(
    `[cf-auto-setup] D1 schema synced (${schemaResult.statementsCount} statement(s), ${schemaResult.upgradedColumns} upgraded column(s)).`,
  );

  const r2 = await ensureR2Bucket(client, r2Name);
  logger.log(
    `[cf-auto-setup] R2 bucket '${r2.name}' ready (${r2.created ? "created" : "reused"}).`,
  );

  const pages = await syncPagesProject(client, {
    projectName,
    productionBranch,
    dbUuid: d1.uuid,
    bucketName: r2.name,
    env,
  });
  logger.log(
    pages.patched
      ? `[cf-auto-setup] Pages project '${pages.projectName}' synced (added missing keys: ${pages.addedKeys.join(", ") || "bindings only"}; existing secrets preserved).`
      : `[cf-auto-setup] Pages project '${pages.projectName}' already up to date (reused bindings & secrets).`,
  );

  const pagesTomlPath = await writeWranglerPagesToml(cwd, {
    projectName: pages.projectName,
    d1Name: d1.name,
    dbUuid: d1.uuid,
    bucketName: r2.name,
  });

  return {
    skipped: false,
    d1,
    schemaResult,
    r2,
    pages,
    pagesTomlPath,
  };
}

const isDirectRun =
  typeof process.argv[1] === "string" &&
  import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;

if (isDirectRun) {
  runCloudflareAutoSetup().catch((error) => {
    const msg = redactToken(
      error instanceof Error ? error.message : String(error),
      process.env.CLOUDFLARE_API_TOKEN?.trim(),
    );
    console.error(`[cf-auto-setup] Error: ${msg}`);
    process.exitCode = 1;
  });
}
