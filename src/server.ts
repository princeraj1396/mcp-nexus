// Master MCP Server & meta-tools definition

import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { discoverRemoteMcp, executeRemoteTool } from "./proxy/client";
import {
  deleteMcpServer,
  getMcpServerByAlias,
  listMcpServers,
  logToolExecution,
  upsertMcpServer,
} from "./storage/d1";
import { offloadLargeOutputIfNeeded, readR2Output } from "./storage/r2";
import type { Env } from "./types";
import { decryptSecret, encryptSecret } from "./utils/crypto";

function getErrorMessage(error: unknown): string {
  if (error instanceof Error) {
    return error.message;
  }
  return String(error);
}

function requireEncryptionKey(env: Env): string {
  if (!env.ENCRYPTION_KEY || env.ENCRYPTION_KEY.trim().length === 0) {
    throw new Error(
      "Server misconfigured: ENCRYPTION_KEY is not set in Worker environment.",
    );
  }
  return env.ENCRYPTION_KEY;
}

export function createMasterMcpServer(env: Env): McpServer {
  const server = new McpServer({
    name: "mcp-nexus",
    version: "1.0.0",
  });

  // 1) connect_mcp
  server.registerTool(
    "connect_mcp",
    {
      description:
        "Connect or update a remote MCP server by alias and URL. Auto-detects Streamable HTTP or SSE transport, encrypts any authHeader at rest, and caches discovered tool schemas in D1.",
      inputSchema: {
        alias: z
          .string()
          .min(1)
          .max(64)
          .regex(
            /^[a-zA-Z0-9_-]+$/,
            "Alias may only contain letters, numbers, underscores, and hyphens.",
          )
          .describe('Short unique identifier for the remote MCP (e.g. "github", "notion", "stripe")'),
        url: z
          .string()
          .url()
          .describe("Remote MCP server endpoint URL (http:// or https://)"),
        authHeader: z
          .string()
          .optional()
          .describe('Optional full Authorization header value (e.g. "Bearer sk-...")'),
        transport: z
          .enum(["auto", "streamable-http", "sse"])
          .optional()
          .default("auto")
          .describe('Preferred transport ("auto" probes Streamable HTTP then falls back to SSE)'),
      },
    },
    async ({ alias, url, authHeader, transport }) => {
      try {
        const trimmedAuth = authHeader?.trim();
        const hasAuth = Boolean(trimmedAuth && trimmedAuth.length > 0);
        const encryptionKey = hasAuth ? requireEncryptionKey(env) : null;

        const { tools, resolvedTransport } = await discoverRemoteMcp(
          url,
          hasAuth ? trimmedAuth : undefined,
          transport,
        );

        const encryptedAuth =
          hasAuth && trimmedAuth && encryptionKey
            ? await encryptSecret(trimmedAuth, encryptionKey)
            : null;

        await upsertMcpServer(env.DB, {
          alias,
          url,
          transportType: resolvedTransport,
          encryptedAuth,
          toolsCache: tools,
        });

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
          `URL: ${url}`,
          `Resolved Transport: ${resolvedTransport}`,
          `Auth Configured: ${hasAuth ? "yes (encrypted at rest)" : "no"}`,
          `Discovered Tools (${tools.length}):`,
          toolLines,
        ].join("\n");

        return {
          content: [{ type: "text" as const, text: responseText }],
        };
      } catch (error) {
        return {
          isError: true,
          content: [
            {
              type: "text" as const,
              text: `Failed to connect MCP '${alias}': ${getErrorMessage(error)}`,
            },
          ],
        };
      }
    },
  );

  // 2) list_mcps
  server.registerTool(
    "list_mcps",
    {
      description:
        "List all currently connected remote MCP servers and their cached tool schemas (name, description, and inputSchema) so you know what tools are available for call_tool.",
      inputSchema: {},
    },
    async () => {
      try {
        const servers = await listMcpServers(env.DB);

        if (servers.length === 0) {
          return {
            content: [
              {
                type: "text" as const,
                text: "No remote MCP servers are currently connected. Use connect_mcp with an alias, URL, and optional authHeader to add one.",
              },
            ],
          };
        }

        const sections = servers.map((srv) => {
          const toolEntries =
            srv.tools.length > 0
              ? srv.tools
                  .map((tool) =>
                    [
                      `  - ${tool.name}${tool.description ? `: ${tool.description}` : ""}`,
                      `    inputSchema: ${JSON.stringify(tool.inputSchema)}`,
                    ].join("\n"),
                  )
                  .join("\n")
              : "  (No cached tools)";

          return [
            `### ${srv.alias}`,
            `- URL: ${srv.url}`,
            `- Transport: ${srv.transport_type}`,
            `- Auth Configured: ${srv.has_auth ? "yes" : "no"}`,
            `- Updated At: ${srv.updated_at}`,
            `- Tools (${srv.tools.length}):`,
            toolEntries,
          ].join("\n");
        });

        return {
          content: [
            {
              type: "text" as const,
              text: `Connected MCP Servers (${servers.length}):\n\n${sections.join("\n\n")}`,
            },
          ],
        };
      } catch (error) {
        return {
          isError: true,
          content: [
            {
              type: "text" as const,
              text: `Failed to list connected MCP servers: ${getErrorMessage(error)}`,
            },
          ],
        };
      }
    },
  );

  // 3) call_tool
  server.registerTool(
    "call_tool",
    {
      description:
        "Execute a tool on a connected remote MCP server by alias and toolName. Automatically logs execution telemetry to D1 and offloads outputs exceeding 15,000 characters to R2.",
      inputSchema: {
        alias: z.string().min(1).describe("Alias of the connected remote MCP server"),
        toolName: z.string().min(1).describe("Name of the tool to invoke on the remote MCP server"),
        args: z
          .record(z.string(), z.unknown())
          .optional()
          .default({})
          .describe("JSON arguments object to pass to the remote tool"),
      },
    },
    async ({ alias, toolName, args }) => {
      const startTime = Date.now();

      try {
        const record = await getMcpServerByAlias(env.DB, alias);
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

        let decryptedAuth: string | undefined;
        if (record.encrypted_auth) {
          const encryptionKey = requireEncryptionKey(env);
          decryptedAuth = await decryptSecret(
            record.encrypted_auth,
            encryptionKey,
          );
        }

        const result = await executeRemoteTool({
          url: record.url,
          authHeader: decryptedAuth,
          transportType: record.transport_type,
          toolName,
          args,
        });

        const offloadResult = await offloadLargeOutputIfNeeded(
          env.STORAGE,
          alias,
          toolName,
          result.rawText,
        );

        const responseText = offloadResult.offloaded
          ? offloadResult.summaryText
          : offloadResult.text;

        await logToolExecution(env.DB, {
          alias,
          tool_name: toolName,
          status: result.isError ? "error" : "success",
          duration_ms: Date.now() - startTime,
          r2_output_key: offloadResult.offloaded ? offloadResult.key : null,
          error_message: result.isError ? responseText.slice(0, 500) : null,
        });

        return {
          isError: result.isError,
          content: [{ type: "text" as const, text: responseText }],
        };
      } catch (error) {
        const message = getErrorMessage(error);
        await logToolExecution(env.DB, {
          alias,
          tool_name: toolName,
          status: "error",
          duration_ms: Date.now() - startTime,
          r2_output_key: null,
          error_message: message.slice(0, 500),
        });

        return {
          isError: true,
          content: [
            {
              type: "text" as const,
              text: `Failed to execute tool '${toolName}' on MCP '${alias}': ${message}`,
            },
          ],
        };
      }
    },
  );

  // 4) disconnect_mcp
  server.registerTool(
    "disconnect_mcp",
    {
      description:
        "Disconnect and permanently remove a registered remote MCP server, its encrypted credentials, and its cached tool schemas from D1.",
      inputSchema: {
        alias: z.string().min(1).describe("Alias of the remote MCP server to disconnect"),
      },
    },
    async ({ alias }) => {
      try {
        const deleted = await deleteMcpServer(env.DB, alias);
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
        return {
          isError: true,
          content: [
            {
              type: "text" as const,
              text: `Failed to disconnect MCP '${alias}': ${getErrorMessage(error)}`,
            },
          ],
        };
      }
    },
  );

  // 5) read_r2_output
  server.registerTool(
    "read_r2_output",
    {
      description:
        "Read paginated chunks of an oversized remote tool output that was offloaded to Cloudflare R2.",
      inputSchema: {
        key: z.string().min(1).describe('Exact R2 object key (starting with "outputs/") returned by call_tool'),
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
          .describe("Maximum number of characters to return (1-15000, default: 12000)"),
      },
    },
    async ({ key, offset, limit }) => {
      try {
        const chunk = await readR2Output(env.STORAGE, key, offset, limit);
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
        return {
          isError: true,
          content: [
            {
              type: "text" as const,
              text: `Failed to read R2 output '${key}': ${getErrorMessage(error)}`,
            },
          ],
        };
      }
    },
  );

  return server;
}
