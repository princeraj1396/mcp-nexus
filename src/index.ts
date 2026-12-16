// Hono HTTP entry point & secret URL path router

import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { Hono, type Context } from "hono";
import { createMasterMcpServer } from "./server";
import type { Env } from "./types";
import { constantTimeEqual, redactSensitiveText } from "./utils/crypto";

const app = new Hono<{ Bindings: Env }>();

// Public health check endpoint
app.get("/health", (c) => {
  return c.json({ status: "ok", service: "mcp-nexus" });
});

// Constant-time secret-path validation middleware for all /:secret/* routes
app.use("/:secret/*", async (c, next) => {
  const configuredSecret = c.env.SECRET_SLUG;
  if (!configuredSecret || configuredSecret.trim().length === 0) {
    return c.json({ error: "Server misconfigured" }, 500);
  }

  const providedSecret = c.req.param("secret") ?? "";
  if (!constantTimeEqual(providedSecret, configuredSecret)) {
    return c.json({ error: "Not found" }, 404);
  }

  await next();
});

async function handleMcpRequest(c: Context<{ Bindings: Env }>): Promise<Response> {
  const server = createMasterMcpServer(c.env);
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

// Hide all unknown routes with 404
app.notFound((c) => {
  return c.json({ error: "Not found" }, 404);
});

app.onError((error, c) => {
  const rawMessage = error instanceof Error ? error.message : String(error);
  const safeMessage = redactSensitiveText(rawMessage, [
    c.env.SECRET_SLUG,
    c.env.ENCRYPTION_KEY,
  ]);
  console.error("Unhandled mcp-nexus worker error:", safeMessage);
  return c.json({ error: "Internal server error" }, 500);
});

export default app;
