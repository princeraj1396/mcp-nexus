// Auto-detection for SSE and Streamable HTTP transports

import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { SSEClientTransport } from "@modelcontextprotocol/sdk/client/sse.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import type { TransportType } from "../types";

export type ResolvedTransport = "streamable-http" | "sse";

export interface DualTransportConnection {
  client: Client;
  resolvedTransport: ResolvedTransport;
  cleanup: () => Promise<void>;
}

const CONNECTION_TIMEOUT_MS = 12_000;
const CLIENT_INFO = {
  name: "mcp-nexus",
  version: "1.0.0",
};

function isPrivateIpv4(hostname: string): boolean {
  const parts = hostname.split(".");
  if (parts.length !== 4) {
    return false;
  }

  const octets = parts.map((part) => {
    if (!/^\d+$/.test(part)) {
      return Number.NaN;
    }
    return Number.parseInt(part, 10);
  });

  if (octets.some((n) => Number.isNaN(n) || n < 0 || n > 255)) {
    return false;
  }

  const [a, b] = octets;
  if (a === 10) return true; // 10.0.0.0/8
  if (a === 127) return true; // 127.0.0.0/8 (loopback)
  if (a === 0) return true; // 0.0.0.0/8
  if (a === 169 && b === 254) return true; // 169.254.0.0/16 (link-local / cloud metadata)
  if (a === 192 && b === 168) return true; // 192.168.0.0/16
  if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12

  return false;
}

function extractMappedIpv4FromIpv6(normalizedHost: string): string | null {
  if (!normalizedHost.startsWith("::ffff:")) {
    return null;
  }

  const suffix = normalizedHost.slice("::ffff:".length);
  if (suffix.includes(".")) {
    return suffix;
  }

  // WHATWG URL normalizes ::ffff:a.b.c.d into hex form ::ffff:XXYY:ZZWW
  const hexMatch = /^([0-9a-f]{1,4}):([0-9a-f]{1,4})$/i.exec(suffix);
  if (!hexMatch) {
    return null;
  }

  const high = Number.parseInt(hexMatch[1], 16);
  const low = Number.parseInt(hexMatch[2], 16);
  const a = (high >> 8) & 0xff;
  const b = high & 0xff;
  const c = (low >> 8) & 0xff;
  const d = low & 0xff;
  return `${a}.${b}.${c}.${d}`;
}

function isBlockedIpv6(normalizedHost: string): boolean {
  if (!normalizedHost.includes(":")) {
    return false;
  }

  // Loopback (::1) and unspecified (:: / 0:0:0:0:0:0:0:0)
  if (
    normalizedHost === "::1" ||
    normalizedHost === "::" ||
    /^0(:0)+$/.test(normalizedHost) ||
    /^0(:0)+:1$/.test(normalizedHost)
  ) {
    return true;
  }

  // Unique Local Addresses (fc00::/7 -> fc00:: to fdff::)
  if (/^f[cd][0-9a-f]{0,2}:/i.test(normalizedHost)) {
    return true;
  }

  // Link-Local Addresses (fe80::/10 -> fe80:: to febf::)
  if (/^fe[89ab][0-9a-f]:/i.test(normalizedHost)) {
    return true;
  }

  // IPv4-mapped IPv6 addresses (::ffff:a.b.c.d or ::ffff:xxyy:zzww)
  const mappedIpv4 = extractMappedIpv4FromIpv6(normalizedHost);
  if (mappedIpv4 && isPrivateIpv4(mappedIpv4)) {
    return true;
  }

  return false;
}

export function validateRemoteMcpUrl(rawUrl: string): URL {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new Error(`Invalid remote MCP URL: "${rawUrl}".`);
  }

  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new Error(
      `Unsupported URL protocol "${parsed.protocol}". Only http: and https: are allowed.`,
    );
  }

  const rawHost = parsed.hostname.toLowerCase();
  const normalizedHost =
    rawHost.startsWith("[") && rawHost.endsWith("]")
      ? rawHost.slice(1, -1)
      : rawHost;

  if (
    normalizedHost === "localhost" ||
    normalizedHost.endsWith(".localhost") ||
    normalizedHost.endsWith(".local") ||
    normalizedHost === "127.0.0.1" ||
    normalizedHost === "0.0.0.0" ||
    rawHost === "[::1]" ||
    isPrivateIpv4(normalizedHost) ||
    isBlockedIpv6(normalizedHost)
  ) {
    throw new Error(
      `Blocked remote MCP URL target "${parsed.hostname}": localhost, .local, and private/loopback network addresses are not permitted.`,
    );
  }

  return parsed;
}

function getErrorMessage(error: unknown): string {
  if (error instanceof Error) {
    return error.message;
  }
  return String(error);
}

async function attemptSingleTransport(
  url: URL,
  mode: ResolvedTransport,
  requestInit: RequestInit | undefined,
  authHeader: string | undefined,
): Promise<DualTransportConnection> {
  const client = new Client(CLIENT_INFO);

  const authFetch: typeof fetch | undefined = authHeader
    ? (input, init) => {
        const headers = new Headers(init?.headers);
        if (!headers.has("Authorization")) {
          headers.set("Authorization", authHeader);
        }
        return fetch(input, { ...init, headers });
      }
    : undefined;

  const transport =
    mode === "streamable-http"
      ? new StreamableHTTPClientTransport(url, {
          requestInit,
          ...(authFetch ? { fetch: authFetch } : {}),
        })
      : new SSEClientTransport(url, {
          requestInit,
          ...(authFetch ? { fetch: authFetch } : {}),
        });

  let timeoutId: ReturnType<typeof setTimeout> | undefined;

  const timeoutPromise = new Promise<never>((_, reject) => {
    timeoutId = setTimeout(() => {
      reject(
        new Error(
          `Connection timed out after ${CONNECTION_TIMEOUT_MS / 1000}s using ${mode} transport.`,
        ),
      );
    }, CONNECTION_TIMEOUT_MS);
  });

  try {
    await Promise.race([client.connect(transport), timeoutPromise]);
  } catch (error) {
    try {
      await client.close();
    } catch {
      // Ignore cleanup errors after failed connect
    }
    throw error;
  } finally {
    if (timeoutId !== undefined) {
      clearTimeout(timeoutId);
    }
  }

  return {
    client,
    resolvedTransport: mode,
    cleanup: async () => {
      try {
        await client.close();
      } catch {
        // Ignore cleanup errors on close
      }
    },
  };
}

export async function connectWithDualTransport(
  rawUrl: string,
  authHeader?: string,
  preferredTransport: TransportType = "auto",
): Promise<DualTransportConnection> {
  const url = validateRemoteMcpUrl(rawUrl);
  const trimmedAuth = authHeader?.trim();
  const effectiveAuth =
    trimmedAuth && trimmedAuth.length > 0 ? trimmedAuth : undefined;

  const requestInit: RequestInit | undefined = effectiveAuth
    ? { headers: { Authorization: effectiveAuth } }
    : undefined;

  if (preferredTransport === "streamable-http") {
    return attemptSingleTransport(
      url,
      "streamable-http",
      requestInit,
      effectiveAuth,
    );
  }

  if (preferredTransport === "sse") {
    return attemptSingleTransport(url, "sse", requestInit, effectiveAuth);
  }

  try {
    return await attemptSingleTransport(
      url,
      "streamable-http",
      requestInit,
      effectiveAuth,
    );
  } catch (streamableError) {
    try {
      return await attemptSingleTransport(
        url,
        "sse",
        requestInit,
        effectiveAuth,
      );
    } catch (sseError) {
      throw new Error(
        `Failed to connect to remote MCP server "${url.origin}${url.pathname}" via both transports. Streamable HTTP error: ${getErrorMessage(streamableError)} | SSE fallback error: ${getErrorMessage(sseError)}`,
      );
    }
  }
}
