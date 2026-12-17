import { afterEach, describe, expect, it, vi } from "vitest";
import { discoverRemoteMcp, executeRemoteTool } from "../src/proxy/client";
import {
  createSafeFetch,
  formatUpstreamHttpError,
  parseRetryAfterSeconds,
  validateRemoteMcpUrl,
} from "../src/proxy/transport";

describe("transport SSRF & redirect protection", () => {
  it("allows valid public http and https URLs", () => {
    expect(validateRemoteMcpUrl("https://mcp.example.com/sse").hostname).toBe(
      "mcp.example.com",
    );
    expect(validateRemoteMcpUrl("http://93.184.216.34:8080/mcp").hostname).toBe(
      "93.184.216.34",
    );
  });

  it.each([
    "file:///etc/passwd",
    "ftp://example.com/mcp",
    "http://localhost:3000/mcp",
    "https://sub.localhost/mcp",
    "http://printer.local/mcp",
    "http://127.0.0.1/mcp",
    "http://0.0.0.0/mcp",
    "http://10.0.0.5/mcp",
    "http://172.16.0.1/mcp",
    "http://172.31.255.254/mcp",
    "http://192.168.1.10/mcp",
    "http://169.254.169.254/latest/meta-data/",
    "http://100.64.0.1/mcp",
    "http://100.127.255.254/mcp",
    "http://224.0.0.1/mcp",
    "http://240.0.0.1/mcp",
    "http://[::1]/mcp",
    "http://[::]/mcp",
    "http://[fc00::1]/mcp",
    "http://[fd12:3456::1]/mcp",
    "http://[fe80::1]/mcp",
    "http://[::ffff:127.0.0.1]/mcp",
    "http://[::ffff:7f00:1]/mcp",
    "http://[::ffff:169.254.169.254]/mcp",
  ])("blocks unsafe or private URL: %s", (unsafeUrl) => {
    expect(() => validateRemoteMcpUrl(unsafeUrl)).toThrow();
  });

  it("injects Authorization on same-origin requests and strips it on cross-origin redirects", async () => {
    const cancelSpy = vi.fn().mockResolvedValue(undefined);
    const seenCalls: Array<{
      url: string;
      method?: string;
      body?: BodyInit | null;
      redirect?: RequestRedirect;
      auth: string | null;
      contentType: string | null;
    }> = [];

    const fetchMock = vi.fn<typeof fetch>().mockImplementation(async (url, init) => {
      const hdrs = new Headers(init?.headers);
      seenCalls.push({
        url: String(url),
        method: init?.method,
        body: init?.body,
        redirect: init?.redirect,
        auth: hdrs.get("Authorization"),
        contentType: hdrs.get("Content-Type"),
      });

      if (seenCalls.length === 1) {
        return {
          status: 302,
          headers: new Headers({ location: "https://other.example.org/mcp" }),
          body: { cancel: cancelSpy } as unknown as ReadableStream,
        } as Response;
      }
      return new Response("ok", { status: 200 });
    });

    vi.stubGlobal("fetch", fetchMock);

    const safeFetch = createSafeFetch(
      "https://api.example.com",
      "Bearer secret-token",
    );
    const res = await safeFetch("https://api.example.com/mcp", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ hello: "world" }),
    });

    expect(res.status).toBe(200);
    expect(cancelSpy).toHaveBeenCalledTimes(1);
    expect(seenCalls).toHaveLength(2);

    expect(seenCalls[0].auth).toBe("Bearer secret-token");
    expect(seenCalls[0].redirect).toBe("manual");

    expect(seenCalls[1].url).toBe("https://other.example.org/mcp");
    expect(seenCalls[1].auth).toBeNull();
    expect(seenCalls[1].method).toBe("GET");
    expect(seenCalls[1].body).toBeUndefined();
    expect(seenCalls[1].contentType).toBeNull();
  });

  it("blocks HTTP 3xx redirects targeting private/loopback addresses", async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValueOnce({
      status: 307,
      headers: new Headers({ location: "http://169.254.169.254/latest" }),
      body: { cancel: vi.fn().mockResolvedValue(undefined) } as unknown as ReadableStream,
    } as Response);

    vi.stubGlobal("fetch", fetchMock);

    const safeFetch = createSafeFetch("https://api.example.com");
    await expect(safeFetch("https://api.example.com/mcp")).rejects.toThrow(
      /Blocked remote MCP URL target/i,
    );
  });

  it("enforces maximum of 3 redirect hops", async () => {
    const fetchMock = vi.fn<typeof fetch>().mockImplementation(async () => ({
      status: 302,
      headers: new Headers({ location: "https://api.example.com/loop" }),
      body: { cancel: vi.fn().mockResolvedValue(undefined) } as unknown as ReadableStream,
    }) as Response);

    vi.stubGlobal("fetch", fetchMock);

    const safeFetch = createSafeFetch("https://api.example.com");
    await expect(safeFetch("https://api.example.com/loop")).rejects.toThrow(
      /exceeded maximum redirect limit/i,
    );
    expect(fetchMock).toHaveBeenCalledTimes(4); // initial + 3 hops
  });

  it("classifies upstream 429 (with Retry-After) and 502/503/504 responses cleanly", async () => {
    expect(parseRetryAfterSeconds("12")).toBe(12);
    expect(parseRetryAfterSeconds("0")).toBe(1);
    expect(parseRetryAfterSeconds("invalid")).toBeNull();
    expect(parseRetryAfterSeconds(null)).toBeNull();
    expect(formatUpstreamHttpError(429, "7")).toContain("429 Too Many Requests");
    expect(formatUpstreamHttpError(429, "7")).toContain("7s");
    expect(formatUpstreamHttpError(503)).toContain("503 Service Unavailable");

    const cancelSpy = vi.fn().mockResolvedValue(undefined);
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce({
        status: 429,
        headers: new Headers({ "retry-after": "9" }),
        body: { cancel: cancelSpy } as unknown as ReadableStream,
      } as Response)
      .mockResolvedValueOnce({
        status: 503,
        headers: new Headers(),
        body: { cancel: cancelSpy } as unknown as ReadableStream,
      } as Response);

    vi.stubGlobal("fetch", fetchMock);
    const safeFetch = createSafeFetch("https://api.example.com");

    await expect(safeFetch("https://api.example.com/mcp")).rejects.toThrow(
      /429 Too Many Requests.*Retry after ~9s/i,
    );
    await expect(safeFetch("https://api.example.com/mcp")).rejects.toThrow(
      /503 Service Unavailable/i,
    );
    expect(cancelSpy).toHaveBeenCalledTimes(2);
    vi.unstubAllGlobals();
  });

  it("retries read-only discoverRemoteMcp once on transient 503 without retrying mutating executeRemoteTool", async () => {
    let initAttempts = 0;
    const postMethods: string[] = [];

    const fetchMock = vi.fn<typeof fetch>().mockImplementation(async (_input, init) => {
      const method = (init?.method ?? "GET").toUpperCase();
      if (method === "GET") {
        return new Response("", { status: 405 });
      }
      if (method === "DELETE") {
        return new Response("", { status: 204 });
      }

      const payload = init?.body ? JSON.parse(String(init.body)) : {};
      postMethods.push(String(payload.method ?? ""));

      if (payload.method === "initialize") {
        initAttempts += 1;
        if (initAttempts === 1) {
          return new Response("bad gateway", { status: 503 });
        }
        return new Response(
          JSON.stringify({
            jsonrpc: "2.0",
            id: payload.id,
            result: {
              protocolVersion: "2025-03-26",
              capabilities: {},
              serverInfo: { name: "remote", version: "1.0.0" },
            },
          }),
          { status: 200, headers: { "content-type": "application/json" } },
        );
      }

      if (payload.method === "notifications/initialized") {
        return new Response("", { status: 202 });
      }

      if (payload.method === "tools/list") {
        return new Response(
          JSON.stringify({
            jsonrpc: "2.0",
            id: payload.id,
            result: {
              tools: [{ name: "ping", description: "Ping", inputSchema: { type: "object" } }],
            },
          }),
          { status: 200, headers: { "content-type": "application/json" } },
        );
      }

      return new Response("", { status: 404 });
    });
    vi.stubGlobal("fetch", fetchMock);

    const discovered = await discoverRemoteMcp(
      "https://mcp.example.com/mcp",
      "Bearer tok",
      "streamable-http",
      { retryDelayMs: 0 },
    );
    expect(discovered.tools).toHaveLength(1);
    expect(discovered.tools[0].name).toBe("ping");
    expect(initAttempts).toBe(2);
    expect(postMethods).toEqual([
      "initialize",
      "initialize",
      "notifications/initialized",
      "tools/list",
    ]);

    // executeRemoteTool must NEVER auto-retry 503 errors
    const execFetch = vi
      .fn<typeof fetch>()
      .mockResolvedValue(new Response("upstream unavailable", { status: 503 }));
    vi.stubGlobal("fetch", execFetch);

    await expect(
      executeRemoteTool({
        url: "https://mcp.example.com/mcp",
        authHeader: "Bearer tok",
        transportType: "streamable-http",
        toolName: "create_issue",
        args: { title: "dup check" },
      }),
    ).rejects.toThrow(/503 Service Unavailable/);
    expect(execFetch).toHaveBeenCalledTimes(1);
    vi.unstubAllGlobals();
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
});
