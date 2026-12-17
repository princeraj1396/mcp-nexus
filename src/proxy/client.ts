// Remote MCP connection & tool execution proxy

import type {
  CachedToolSchema,
  McpServerRecord,
  ProxyToolCallResult,
  TransportType,
} from "../types";
import { redactSensitiveText } from "../utils/crypto";
import { resolveServerAuthHeader } from "./oauth";
import {
  connectWithDualTransport,
  type ResolvedTransport,
} from "./transport";

const LIST_TOOLS_TIMEOUT_MS = 15_000;
const TOOL_CALL_TIMEOUT_MS = 25_000;

async function withTimeout<T>(
  operation: Promise<T>,
  timeoutMs: number,
  label: string,
): Promise<T> {
  operation.catch(() => undefined);

  let timeoutId: ReturnType<typeof setTimeout> | undefined;

  const timeoutPromise = new Promise<never>((_, reject) => {
    timeoutId = setTimeout(() => {
      reject(new Error(`${label} timed out after ${timeoutMs / 1000}s.`));
    }, timeoutMs);
  });

  try {
    return await Promise.race([operation, timeoutPromise]);
  } finally {
    if (timeoutId !== undefined) {
      clearTimeout(timeoutId);
    }
  }
}

function safeJsonStringify(value: unknown): string {
  try {
    return JSON.stringify(value) ?? "";
  } catch {
    return String(value);
  }
}

function serializeToolContent(content: unknown): string {
  if (Array.isArray(content)) {
    return content
      .map((item) => {
        if (typeof item === "object" && item !== null) {
          const record = item as Record<string, unknown>;
          if (record.type === "text" && typeof record.text === "string") {
            return record.text;
          }
          if (
            record.type === "resource" &&
            typeof record.resource === "object" &&
            record.resource !== null
          ) {
            const res = record.resource as Record<string, unknown>;
            if (typeof res.text === "string") {
              return res.text;
            }
          }
        }
        return safeJsonStringify(item);
      })
      .join("\n");
  }

  if (typeof content === "string") {
    return content;
  }

  return safeJsonStringify(content ?? "");
}

export async function discoverRemoteMcp(
  url: string,
  authHeader?: string,
  preferredTransport: TransportType = "auto",
): Promise<{
  tools: CachedToolSchema[];
  resolvedTransport: ResolvedTransport;
}> {
  const { client, resolvedTransport, cleanup } = await connectWithDualTransport(
    url,
    authHeader,
    preferredTransport,
  );

  try {
    const response = await withTimeout(
      client.listTools(),
      LIST_TOOLS_TIMEOUT_MS,
      "Remote MCP tools/list",
    );
    const tools: CachedToolSchema[] = (response.tools ?? []).map((tool) => ({
      name: tool.name,
      description: tool.description ?? "",
      inputSchema:
        (tool.inputSchema as Record<string, unknown>) ?? {
          type: "object",
          properties: {},
        },
    }));

    return {
      tools,
      resolvedTransport,
    };
  } finally {
    await cleanup();
  }
}

export async function executeRemoteTool(params: {
  url: string;
  authHeader?: string;
  transportType: TransportType;
  toolName: string;
  args?: Record<string, unknown>;
}): Promise<ProxyToolCallResult> {
  const { client, cleanup } = await connectWithDualTransport(
    params.url,
    params.authHeader,
    params.transportType,
  );

  try {
    const result = await withTimeout(
      client.callTool({
        name: params.toolName,
        arguments: params.args ?? {},
      }),
      TOOL_CALL_TIMEOUT_MS,
      `Remote MCP tool '${params.toolName}'`,
    );

    const rawText = serializeToolContent(result.content);

    return {
      content: result.content,
      isError: Boolean(result.isError),
      rawText,
    };
  } finally {
    await cleanup();
  }
}

export async function discoverRemoteMcpForRecord(params: {
  db: D1Database;
  record: McpServerRecord;
  encryptionKey?: string;
}): Promise<{
  tools: CachedToolSchema[];
  resolvedTransport: ResolvedTransport;
}> {
  const { authHeader, secretsToRedact } = await resolveServerAuthHeader({
    db: params.db,
    record: params.record,
    encryptionKey: params.encryptionKey,
  });

  try {
    return await discoverRemoteMcp(
      params.record.url,
      authHeader,
      params.record.transport_type,
    );
  } catch (error) {
    const rawMsg = error instanceof Error ? error.message : String(error);
    throw new Error(redactSensitiveText(rawMsg, secretsToRedact));
  }
}

export async function executeRemoteToolForRecord(params: {
  db: D1Database;
  record: McpServerRecord;
  encryptionKey?: string;
  toolName: string;
  args?: Record<string, unknown>;
}): Promise<{
  result: ProxyToolCallResult;
  secretsToRedact: string[];
}> {
  const { authHeader, secretsToRedact } = await resolveServerAuthHeader({
    db: params.db,
    record: params.record,
    encryptionKey: params.encryptionKey,
  });

  try {
    const result = await executeRemoteTool({
      url: params.record.url,
      authHeader,
      transportType: params.record.transport_type,
      toolName: params.toolName,
      args: params.args,
    });

    return {
      result,
      secretsToRedact,
    };
  } catch (error) {
    const rawMsg = error instanceof Error ? error.message : String(error);
    throw new Error(redactSensitiveText(rawMsg, secretsToRedact));
  }
}
