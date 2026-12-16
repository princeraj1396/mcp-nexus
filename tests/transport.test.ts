import { describe, expect, it, vi } from "vitest";
import {
  createSafeFetch,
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
});
