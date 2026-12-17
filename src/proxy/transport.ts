// Auto-detection for SSE and Streamable HTTP transports

import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { SSEClientTransport } from "@modelcontextprotocol/sdk/client/sse.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { APP_VERSION, type TransportType } from "../types";

export type ResolvedTransport = "streamable-http" | "sse";

export interface DualTransportConnection {
  client: Client;
  resolvedTransport: ResolvedTransport;
  cleanup: () => Promise<void>;
}

const CONNECTION_TIMEOUT_MS = 12_000;
const MAX_REDIRECTS = 3;
const REDIRECT_STATUSES = new Set([301, 302, 303, 307, 308]);
const TRANSIENT_UPSTREAM_STATUSES = new Set([502, 503, 504]);
const CLIENT_INFO = {
  name: "mcp-nexus",
  version: APP_VERSION,
};

export function parseRetryAfterSeconds(rawHeader: string | null): number | null {
  if (!rawHeader) {
    return null;
  }
  const trimmed = rawHeader.trim();
  if (!trimmed) {
    return null;
  }
  if (/^\d+$/.test(trimmed)) {
    const secs = Number.parseInt(trimmed, 10);
    if (secs <= 0) {
      return 1;
    }
    return Math.min(3600, secs);
  }
  const targetMs = Date.parse(trimmed);
  if (Number.isFinite(targetMs)) {
    const diffSecs = Math.ceil((targetMs - Date.now()) / 1000);
    return Math.min(3600, Math.max(1, diffSecs));
  }
  return null;
}

export function formatUpstreamHttpError(
  status: number,
  retryAfterHeader?: string | null,
): string {
  if (status === 429) {
    const retrySec = parseRetryAfterSeconds(retryAfterHeader ?? null);
    return retrySec !== null
      ? `Remote MCP rate limited (HTTP 429 Too Many Requests). Retry after ~${retrySec}s.`
      : "Remote MCP rate limited (HTTP 429 Too Many Requests). Wait briefly before retrying.";
  }

  const labels: Record<number, string> = {
    502: "Bad Gateway",
    503: "Service Unavailable",
    504: "Gateway Timeout",
  };
  const label = labels[status] ?? "Upstream Error";
  return `Remote MCP upstream unavailable (HTTP ${status} ${label}).`;
}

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
  if (a === 100 && b >= 64 && b <= 127) return true; // 100.64.0.0/10 (CGNAT)
  if (a === 169 && b === 254) return true; // 169.254.0.0/16 (link-local / cloud metadata)
  if (a === 192 && b === 168) return true; // 192.168.0.0/16
  if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12
  if (a >= 224) return true; // 224.0.0.0/4 multicast & 240.0.0.0/4 reserved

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

export function createSafeFetch(
  initialOrigin: string,
  authHeader?: string,
): typeof fetch {
  return async (input, init) => {
    const isRequestInput = input instanceof Request;
    const rawUrl =
      typeof input === "string"
        ? input
        : input instanceof URL
          ? input.toString()
          : input.url;

    let currentUrl = validateRemoteMcpUrl(rawUrl);
    let method = init?.method ?? (isRequestInput ? input.method : undefined);
    let body = init?.body ?? (isRequestInput ? input.body : undefined);
    const signal = init?.signal ?? (isRequestInput ? input.signal : undefined);

    const headers = new Headers(
      init?.headers ?? (isRequestInput ? input.headers : undefined),
    );

    if (authHeader && currentUrl.origin === initialOrigin) {
      if (!headers.has("Authorization")) {
        headers.set("Authorization", authHeader);
      }
    } else if (currentUrl.origin !== initialOrigin) {
      headers.delete("Authorization");
    }

    for (let redirectCount = 0; redirectCount <= MAX_REDIRECTS; redirectCount++) {
      const response = await fetch(currentUrl.toString(), {
        ...init,
        method,
        body,
        headers,
        signal,
        redirect: "manual",
      });

      if (!REDIRECT_STATUSES.has(response.status)) {
        if (
          response.status === 429 ||
          TRANSIENT_UPSTREAM_STATUSES.has(response.status)
        ) {
          const retryAfter = response.headers?.get?.("retry-after") ?? null;
          void response.body?.cancel?.();
          throw new Error(formatUpstreamHttpError(response.status, retryAfter));
        }
        return response;
      }

      const location = response.headers.get("location");
      if (!location) {
        return response;
      }

      void response.body?.cancel();

      if (redirectCount === MAX_REDIRECTS) {
        throw new Error(
          `Remote MCP server exceeded maximum redirect limit (${MAX_REDIRECTS}).`,
        );
      }

      let resolvedNext: URL;
      try {
        resolvedNext = new URL(location, currentUrl);
      } catch {
        throw new Error(
          `Remote MCP server returned an invalid redirect Location header.`,
        );
      }

      const validatedNext = validateRemoteMcpUrl(resolvedNext.toString());

      if (validatedNext.origin !== initialOrigin) {
        headers.delete("Authorization");
      }

      const upperMethod = (method ?? "GET").toUpperCase();
      if (
        response.status === 303 ||
        ((response.status === 301 || response.status === 302) &&
          upperMethod === "POST")
      ) {
        method = "GET";
        body = undefined;
        headers.delete("Content-Type");
        headers.delete("Content-Length");
      }

      currentUrl = validatedNext;
    }

    throw new Error(
      `Remote MCP server exceeded maximum redirect limit (${MAX_REDIRECTS}).`,
    );
  };
}

async function attemptSingleTransport(
  url: URL,
  mode: ResolvedTransport,
  requestInit: RequestInit | undefined,
  authHeader: string | undefined,
): Promise<DualTransportConnection> {
  const client = new Client(CLIENT_INFO);
  const safeFetch = createSafeFetch(url.origin, authHeader);

  const transport =
    mode === "streamable-http"
      ? new StreamableHTTPClientTransport(url, {
          requestInit,
          fetch: safeFetch,
        })
      : new SSEClientTransport(url, {
          requestInit,
          fetch: safeFetch,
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

  const connectPromise = client.connect(transport);
  connectPromise.catch(() => undefined);

  try {
    await Promise.race([connectPromise, timeoutPromise]);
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
    const firstMsg = getErrorMessage(streamableError);
    if (
      /\b429\b|rate limited/i.test(firstMsg) ||
      /\b401\b|unauthorized|invalid_token/i.test(firstMsg)
    ) {
      throw streamableError;
    }

    try {
      return await attemptSingleTransport(
        url,
        "sse",
        requestInit,
        effectiveAuth,
      );
    } catch (sseError) {
      throw new Error(
        `Failed to connect to remote MCP server "${url.origin}${url.pathname}" via both transports. Streamable HTTP error: ${firstMsg} | SSE fallback error: ${getErrorMessage(sseError)}`,
      );
    }
  }
}
