// Remote MCP connection & tool execution proxy

import type {
  CachedToolSchema,
  ProxyToolCallResult,
  TransportType,
} from "../types";
import {
  connectWithDualTransport,
  type ResolvedTransport,
} from "./transport";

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
    const response = await client.listTools();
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
    const result = await client.callTool({
      name: params.toolName,
      arguments: params.args ?? {},
    });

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
