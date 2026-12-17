import { describe, expect, it } from "vitest";
import app from "../src/index";
import { APP_VERSION, type Env } from "../src/types";

function createTestEnv(overrides?: Partial<Env>): Env {
  return {
    DB: {} as D1Database,
    STORAGE: {} as R2Bucket,
    SECRET_SLUG: "valid-secret-slug-123",
    ENCRYPTION_KEY: "test-encryption-key-xyz",
    ...overrides,
  };
}

describe("HTTP Gateway (src/index.ts)", () => {
  it("returns 200 on /health with baseline security headers", async () => {
    const res = await app.request("/health", {}, createTestEnv());
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ status: "ok", service: "mcp-nexus" });
    expect(res.headers.get("x-content-type-options")).toBe("nosniff");
    expect(res.headers.get("referrer-policy")).toBe("no-referrer");
    expect(res.headers.get("cache-control")).toBe("no-store");
  });

  it("returns 500 when SECRET_SLUG is missing or blank", async () => {
    const res = await app.request(
      "/anything/mcp",
      { method: "POST" },
      createTestEnv({ SECRET_SLUG: "   " }),
    );
    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({ error: "Server misconfigured" });
    expect(res.headers.get("x-content-type-options")).toBe("nosniff");
  });

  it("returns 404 on invalid secret slug and unknown routes", async () => {
    const badSecret = await app.request(
      "/wrong-secret/mcp",
      { method: "POST" },
      createTestEnv(),
    );
    expect(badSecret.status).toBe(404);
    expect(await badSecret.json()).toEqual({ error: "Not found" });

    const unknownRoute = await app.request("/nope", {}, createTestEnv());
    expect(unknownRoute.status).toBe(404);
    expect(unknownRoute.headers.get("cache-control")).toBe("no-store");
  });

  it("enforces 1 MiB Content-Length limit (413) only after validating secret", async () => {
    const unauthLarge = await app.request(
      "/wrong-secret/mcp",
      {
        method: "POST",
        headers: { "content-length": String(2 * 1024 * 1024) },
      },
      createTestEnv(),
    );
    expect(unauthLarge.status).toBe(404);

    const authLarge = await app.request(
      "/valid-secret-slug-123/mcp",
      {
        method: "POST",
        headers: { "content-length": String(2 * 1024 * 1024) },
      },
      createTestEnv(),
    );
    expect(authLarge.status).toBe(413);
    expect(await authLarge.json()).toEqual({ error: "Payload too large" });
    expect(authLarge.headers.get("x-content-type-options")).toBe("nosniff");
  });

  it("handles stateless MCP initialize on /:secret/mcp and returns APP_VERSION", async () => {
    const res = await app.request(
      "/valid-secret-slug-123/mcp",
      {
        method: "POST",
        headers: {
          "content-type": "application/json",
          accept: "application/json, text/event-stream",
        },
        body: JSON.stringify({
          jsonrpc: "2.0",
          id: 1,
          method: "initialize",
          params: {
            protocolVersion: "2025-03-26",
            capabilities: {},
            clientInfo: { name: "vitest", version: "1.0.0" },
          },
        }),
      },
      createTestEnv(),
    );

    expect(res.status).toBe(200);
    expect(res.headers.get("x-content-type-options")).toBe("nosniff");
    expect(res.headers.get("referrer-policy")).toBe("no-referrer");
    const bodyText = await res.text();
    expect(bodyText).toContain("mcp-nexus");
    expect(bodyText).toContain(APP_VERSION);
  });

  it("serves Control Panel HTML on /admin without secrets and redirects browser Accept:text/html on /", async () => {
    const env = createTestEnv({ ADMIN_PASSWORD: "super-secret-admin-pw" });
    const adminRes = await app.request("/admin", {}, env);
    expect(adminRes.status).toBe(200);
    expect(adminRes.headers.get("content-security-policy")).toContain("default-src 'self'");
    const html = await adminRes.text();
    expect(html).not.toContain(env.SECRET_SLUG);
    expect(html).not.toContain("super-secret-admin-pw");

    const browserRoot = await app.request(
      "/",
      { headers: { accept: "text/html" } },
      env,
    );
    expect(browserRoot.status).toBe(302);
    expect(browserRoot.headers.get("location")).toBe("/admin");
  });

  it("extracts opt-in ?agent, ?readonly, ?groups query params and x-mcp-* headers for scoped MCP connections", async () => {
    const queryRes = await app.request(
      "/valid-secret-slug-123/mcp?agent=cursor&readonly=true&groups=Work,DevTools",
      {
        method: "POST",
        headers: {
          "content-type": "application/json",
          accept: "application/json, text/event-stream",
        },
        body: JSON.stringify({
          jsonrpc: "2.0",
          id: 1,
          method: "tools/call",
          params: {
            name: "connect_mcp",
            arguments: { alias: "blocked-srv", url: "https://example.com/mcp" },
          },
        }),
      },
      createTestEnv(),
    );
    expect(queryRes.status).toBe(200);
    expect(await queryRes.text()).toContain("Read-only agent mode");

    const headerRes = await app.request(
      "/valid-secret-slug-123/mcp",
      {
        method: "POST",
        headers: {
          "content-type": "application/json",
          accept: "application/json, text/event-stream",
          "x-mcp-agent": "claude-code",
          "x-mcp-readonly": "1",
          "x-mcp-groups": "Work",
        },
        body: JSON.stringify({
          jsonrpc: "2.0",
          id: 2,
          method: "tools/call",
          params: {
            name: "disconnect_mcp",
            arguments: { alias: "notion" },
          },
        }),
      },
      createTestEnv(),
    );
    expect(headerRes.status).toBe(200);
    expect(await headerRes.text()).toContain("Read-only agent mode");
  });
});
