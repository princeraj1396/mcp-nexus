// Hono HTTP entry point & secret URL path router

import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { Hono, type Context } from "hono";
import {
  handleAdminLogin,
  handleAdminLogout,
  handleAdminSession,
  handleAdminSetup,
  isAdminSetupPending,
} from "./admin/auth";
import { createAdminApiRoutes } from "./admin/routes";
import { ADMIN_PANEL_CSP, renderAdminPanelHtml } from "./admin/ui";
import { createMasterMcpServer } from "./server";
import { getGatewaySetting, MASTER_AI_INSTRUCTION_KEY } from "./storage/d1";
import type { Env, McpAgentContext } from "./types";
import {
  createBrandPngResponse,
  createBrandSvgResponse,
  createFaviconIcoResponse,
  createWebManifestResponse,
} from "./utils/branding";
import { constantTimeEqual, redactSensitiveText } from "./utils/crypto";

const MAX_REQUEST_BODY_BYTES = 1_048_576; // 1 MiB

function isBrowserHtmlNavigation(c: Context<{ Bindings: Env }>): boolean {
  const method = c.req.method.toUpperCase();
  if (method !== "GET" && method !== "HEAD") {
    return false;
  }
  const accept = (c.req.header("accept") ?? "").toLowerCase();
  if (!accept.includes("text/html")) {
    return false;
  }
  const reqPath = c.req.path;
  return (
    reqPath !== "/admin" &&
    reqPath !== "/health" &&
    !reqPath.startsWith("/api/")
  );
}

function applySecurityHeaders(response: Response): Response {
  const headers = new Headers(response.headers);
  headers.set("X-Content-Type-Options", "nosniff");
  headers.set("Referrer-Policy", "no-referrer");

  const contentType = headers.get("content-type") ?? "";
  const existingCacheControl = headers.get("cache-control") ?? "";
  if (
    !contentType.includes("text/event-stream") &&
    !existingCacheControl.startsWith("public,")
  ) {
    headers.set("Cache-Control", "no-store");
  }

  const isNullBodyStatus =
    response.status === 204 ||
    response.status === 205 ||
    response.status === 304;

  return new Response(isNullBodyStatus ? null : response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

const app = new Hono<{ Bindings: Env }>();

// Apply baseline security headers to all responses
app.use("*", async (c, next) => {
  await next();
  c.res = applySecurityHeaders(c.res);
});

// Public health check endpoint
app.get("/health", (c) => {
  return c.json({ status: "ok", service: "mcp-nexus" });
});

// Public cached brand icons, favicons & Web App Manifest (Workers + Pages + Node parity)
app.get("/favicon.svg", () => createBrandSvgResponse("dark"));
app.get("/favicon-light.svg", () => createBrandSvgResponse("light"));
app.get("/favicon.ico", () => createFaviconIcoResponse());
app.get("/favicon-32x32.png", () => createBrandPngResponse("favicon32"));
app.get("/apple-touch-icon.png", () => createBrandPngResponse("apple"));
app.get("/apple-touch-icon-precomposed.png", () => createBrandPngResponse("apple"));
app.get("/icon-192.png", () => createBrandPngResponse("icon192"));
app.get("/icon-512.png", () => createBrandPngResponse("icon512"));
app.get("/manifest.webmanifest", () => createWebManifestResponse());
app.get("/site.webmanifest", () => createWebManifestResponse());

// Control Panel web shell (contains zero embedded secrets; auth handled by /api/admin/*)
app.get("/admin", (c) => {
  c.header("Content-Security-Policy", ADMIN_PANEL_CSP);
  return c.html(renderAdminPanelHtml());
});
app.get("/admin/", (c) => c.redirect("/admin", 302));
app.get("/admin/*", (c) => c.redirect("/admin", 302));

// Redirect browser navigation on root "/" to "/admin"; preserve stealth 404 for non-HTML clients
app.get("/", (c) => {
  const accept = c.req.header("accept") ?? "";
  if (accept.includes("text/html")) {
    return c.redirect("/admin", 302);
  }
  return c.json({ error: "Not found" }, 404);
});

// Admin authentication & session endpoints (1 MiB body limit)
app.use("/api/admin/*", async (c, next) => {
  const contentLengthHeader = c.req.header("content-length");
  if (contentLengthHeader !== undefined) {
    const declaredLength = Number.parseInt(contentLengthHeader, 10);
    if (
      Number.isFinite(declaredLength) &&
      declaredLength > MAX_REQUEST_BODY_BYTES
    ) {
      return c.json({ error: "Payload too large" }, 413);
    }
  }
  await next();
});
app.get("/api/admin/session", handleAdminSession);
app.post("/api/admin/setup", handleAdminSetup);
app.post("/api/admin/login", handleAdminLogin);
app.post("/api/admin/logout", handleAdminLogout);
app.route("/", createAdminApiRoutes());

// Constant-time secret-path validation & body-size guard for all /:secret/* routes
app.use("/:secret/*", async (c, next) => {
  if (c.req.path.startsWith("/api/")) {
    await next();
    return;
  }

  const configuredSecret = c.env.SECRET_SLUG;
  if (!configuredSecret || configuredSecret.trim().length === 0) {
    if (isBrowserHtmlNavigation(c) && (await isAdminSetupPending(c.env))) {
      return c.redirect("/admin", 302);
    }
    return c.json({ error: "Server misconfigured" }, 500);
  }

  const providedSecret = c.req.param("secret") ?? "";
  if (!constantTimeEqual(providedSecret, configuredSecret)) {
    if (isBrowserHtmlNavigation(c) && (await isAdminSetupPending(c.env))) {
      return c.redirect("/admin", 302);
    }
    return c.json({ error: "Not found" }, 404);
  }

  const contentLengthHeader = c.req.header("content-length");
  if (contentLengthHeader !== undefined) {
    const declaredLength = Number.parseInt(contentLengthHeader, 10);
    if (
      Number.isFinite(declaredLength) &&
      declaredLength > MAX_REQUEST_BODY_BYTES
    ) {
      return c.json({ error: "Payload too large" }, 413);
    }
  }

  await next();
});

function extractMcpAgentContext(
  c: Context<{ Bindings: Env }>,
): McpAgentContext {
  const rawAgent = c.req.query("agent") ?? c.req.header("x-mcp-agent");
  const agentName = rawAgent
    ? rawAgent
        .trim()
        .replace(/[^a-zA-Z0-9 _.-]/g, "_")
        .replace(/\s+/g, " ")
        .slice(0, 64)
    : undefined;

  const rawReadOnly =
    c.req.query("readonly") ?? c.req.header("x-mcp-readonly");
  const readOnly = rawReadOnly
    ? ["1", "true", "yes"].includes(rawReadOnly.trim().toLowerCase())
    : false;

  const rawGroups = c.req.query("groups") ?? c.req.header("x-mcp-groups");
  const parsedGroups = rawGroups
    ? Array.from(
        new Set(
          rawGroups
            .split(",")
            .map((g) => g.trim().replace(/\s+/g, " "))
            .filter((g) => g.length > 0 && g.length <= 40),
        ),
      ).slice(0, 25)
    : undefined;

  return {
    ...(agentName && agentName.length > 0 ? { agentName } : {}),
    ...(readOnly ? { readOnly: true } : {}),
    ...(parsedGroups && parsedGroups.length > 0
      ? { allowedGroups: parsedGroups }
      : {}),
  };
}

async function handleMcpRequest(c: Context<{ Bindings: Env }>): Promise<Response> {
  const baseContext = extractMcpAgentContext(c);
  let masterInstruction: string | undefined;

  if (c.env?.DB && typeof c.env.DB.prepare === "function") {
    try {
      const setting = await getGatewaySetting(
        c.env.DB,
        MASTER_AI_INSTRUCTION_KEY,
      );
      const trimmed = setting?.value?.trim();
      if (trimmed && trimmed.length > 0) {
        masterInstruction = trimmed;
      }
    } catch {
      // Non-fatal: proceed cleanly with default gateway instructions
    }
  }

  const agentContext: McpAgentContext = masterInstruction
    ? { ...baseContext, masterInstruction }
    : baseContext;

  let publicOrigin: string | undefined;
  try {
    publicOrigin = new URL(c.req.url).origin;
  } catch {
    publicOrigin = undefined;
  }

  const server = createMasterMcpServer(c.env, agentContext, publicOrigin);
  const transport = new WebStandardStreamableHTTPServerTransport({
    sessionIdGenerator: undefined,
  });

  const cleanup = async (): Promise<void> => {
    try {
      await transport.close();
    } catch {
      // Ignore transport cleanup errors
    }
    try {
      await server.close();
    } catch {
      // Ignore server cleanup errors
    }
  };

  try {
    await server.connect(transport);
    const response = await transport.handleRequest(c.req.raw);
    const contentType = response.headers.get("content-type") ?? "";

    if (contentType.includes("text/event-stream")) {
      c.req.raw.signal.addEventListener(
        "abort",
        () => {
          void cleanup();
        },
        { once: true },
      );
    } else {
      await cleanup();
    }

    return response;
  } catch (error) {
    await cleanup();
    throw error;
  }
}

// Mount stateless Master MCP Server on both Streamable HTTP and SSE paths
app.all("/:secret/mcp", handleMcpRequest);
app.all("/:secret/sse", handleMcpRequest);

// Redirect browser HTML navigations to /admin when initial setup is pending; keep stealth 404 otherwise
app.notFound(async (c) => {
  if (isBrowserHtmlNavigation(c) && (await isAdminSetupPending(c.env))) {
    return c.redirect("/admin", 302);
  }
  return c.json({ error: "Not found" }, 404);
});

app.onError((error, c) => {
  const rawMessage = error instanceof Error ? error.message : String(error);
  const safeMessage = redactSensitiveText(rawMessage, [
    c.env.SECRET_SLUG,
    c.env.ENCRYPTION_KEY,
    c.env.ADMIN_PASSWORD,
  ]);
  console.error("Unhandled mcp-nexus worker error:", safeMessage);
  return applySecurityHeaders(
    c.json({ error: "Internal server error" }, 500),
  );
});

export default app;
