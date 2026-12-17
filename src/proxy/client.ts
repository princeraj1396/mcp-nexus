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

const DISCOVERY_TRANSIENT_RETRY_DELAY_MS = 250;

function isTransientDiscoveryError(error: unknown): boolean {
  const msg = error instanceof Error ? error.message : String(error);
  if (
    /\b400\b|\b401\b|\b403\b|\b404\b|\b429\b|unauthorized|invalid_token|rate limited|Blocked remote MCP URL target|exceeded maximum redirect limit|Invalid remote MCP URL/i.test(
      msg,
    )
  ) {
    return false;
  }
  return /\b502\b|\b503\b|\b504\b|Bad Gateway|Service Unavailable|Gateway Timeout|fetch failed|network error|ECONNRESET|ETIMEDOUT|EAI_AGAIN|socket hang up|temporarily unavailable/i.test(
    msg,
  );
}

async function discoverRemoteMcpOnce(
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

export async function discoverRemoteMcp(
  url: string,
  authHeader?: string,
  preferredTransport: TransportType = "auto",
  options?: { retryDelayMs?: number },
): Promise<{
  tools: CachedToolSchema[];
  resolvedTransport: ResolvedTransport;
}> {
  try {
    return await discoverRemoteMcpOnce(url, authHeader, preferredTransport);
  } catch (error) {
    if (!isTransientDiscoveryError(error)) {
      throw error;
    }

    const delayMs = Math.max(
      0,
      options?.retryDelayMs ?? DISCOVERY_TRANSIENT_RETRY_DELAY_MS,
    );
    if (delayMs > 0) {
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }

    return discoverRemoteMcpOnce(url, authHeader, preferredTransport);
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

function isUnauthorizedRemoteError(error: unknown): boolean {
  const msg = error instanceof Error ? error.message : String(error);
  return /\b401\b|unauthorized|invalid_token/i.test(msg);
}

export async function discoverRemoteMcpForRecord(params: {
  db: D1Database;
  record: McpServerRecord;
  encryptionKey?: string;
}): Promise<{
  tools: CachedToolSchema[];
  resolvedTransport: ResolvedTransport;
}> {
  const resolvedAuth = await resolveServerAuthHeader({
    db: params.db,
    record: params.record,
    encryptionKey: params.encryptionKey,
  });
  const secretsToRedact = [...resolvedAuth.secretsToRedact];

  try {
    return await discoverRemoteMcp(
      params.record.url,
      resolvedAuth.authHeader,
      params.record.transport_type,
    );
  } catch (error) {
    if (params.record.auth_type === "oauth2" && isUnauthorizedRemoteError(error)) {
      try {
        const refreshedAuth = await resolveServerAuthHeader({
          db: params.db,
          record: params.record,
          encryptionKey: params.encryptionKey,
          forceRefresh: true,
        });
        secretsToRedact.push(...refreshedAuth.secretsToRedact);
        return await discoverRemoteMcp(
          params.record.url,
          refreshedAuth.authHeader,
          params.record.transport_type,
        );
      } catch (retryError) {
        const retryMsg =
          retryError instanceof Error ? retryError.message : String(retryError);
        throw new Error(redactSensitiveText(retryMsg, secretsToRedact));
      }
    }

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
  const resolvedAuth = await resolveServerAuthHeader({
    db: params.db,
    record: params.record,
    encryptionKey: params.encryptionKey,
  });
  const secretsToRedact = [...resolvedAuth.secretsToRedact];

  try {
    const result = await executeRemoteTool({
      url: params.record.url,
      authHeader: resolvedAuth.authHeader,
      transportType: params.record.transport_type,
      toolName: params.toolName,
      args: params.args,
    });

    return {
      result,
      secretsToRedact,
    };
  } catch (error) {
    if (params.record.auth_type === "oauth2" && isUnauthorizedRemoteError(error)) {
      try {
        const refreshedAuth = await resolveServerAuthHeader({
          db: params.db,
          record: params.record,
          encryptionKey: params.encryptionKey,
          forceRefresh: true,
        });
        secretsToRedact.push(...refreshedAuth.secretsToRedact);
        const retryResult = await executeRemoteTool({
          url: params.record.url,
          authHeader: refreshedAuth.authHeader,
          transportType: params.record.transport_type,
          toolName: params.toolName,
          args: params.args,
        });

        return {
          result: retryResult,
          secretsToRedact,
        };
      } catch (retryError) {
        const retryMsg =
          retryError instanceof Error ? retryError.message : String(retryError);
        throw new Error(redactSensitiveText(retryMsg, secretsToRedact));
      }
    }

    const rawMsg = error instanceof Error ? error.message : String(error);
    throw new Error(redactSensitiveText(rawMsg, secretsToRedact));
  }
}

