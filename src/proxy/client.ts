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

function serializeToolContent(content: unknown): string {
  if (Array.isArray(content)) {
    return content
      .map((item) => {
        if (
          typeof item === "object" &&
          item !== null &&
          (item as Record<string, unknown>).type === "text" &&
          typeof (item as Record<string, unknown>).text === "string"
        ) {
          return (item as { text: string }).text;
        }
        return JSON.stringify(item);
      })
      .join("\n");
  }

  if (typeof content === "string") {
    return content;
  }

  return JSON.stringify(content ?? "");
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
