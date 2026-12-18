import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { describe, expect, it } from "vitest";
import app from "../src/index";
import { createMasterMcpServer } from "../src/server";
import type { Env } from "../src/types";

const minimalEnv = {
  DB: {} as D1Database,
  STORAGE: {} as R2Bucket,
  SECRET_SLUG: "",
  ENCRYPTION_KEY: "",
} satisfies Env;

describe("Brand Icons, Favicons, Web Manifest & MCP Gateway Identity", () => {
  it("serves public SVG, ICO, PNG icons and Web App Manifest with valid headers and binary signatures", async () => {
    const svgRes = await app.request("http://localhost/favicon.svg", {}, minimalEnv);
    expect(svgRes.status).toBe(200);
    expect(svgRes.headers.get("content-type")).toContain("image/svg+xml");
    expect(svgRes.headers.get("cache-control")).toContain("public,");
    expect(svgRes.headers.get("x-content-type-options")).toBe("nosniff");
    expect(await svgRes.text()).toContain("<svg");

    const lightSvgRes = await app.request("http://localhost/favicon-light.svg", {}, minimalEnv);
    expect(lightSvgRes.status).toBe(200);
    expect(lightSvgRes.headers.get("content-type")).toContain("image/svg+xml");

    const icoRes = await app.request("http://localhost/favicon.ico", {}, minimalEnv);
    expect(icoRes.status).toBe(200);
    expect(icoRes.headers.get("content-type")).toBe("image/x-icon");
    expect(icoRes.headers.get("cache-control")).toContain("public,");
    const icoBytes = new Uint8Array(await icoRes.arrayBuffer());
    expect(Array.from(icoBytes.slice(0, 4))).toEqual([0, 0, 1, 0]);
    expect(icoBytes.length).toBeGreaterThan(500);

    for (const pngPath of [
      "/favicon-32x32.png",
      "/apple-touch-icon.png",
      "/apple-touch-icon-precomposed.png",
      "/icon-192.png",
      "/icon-512.png",
    ]) {
      const pngRes = await app.request(`http://localhost${pngPath}`, {}, minimalEnv);
      expect(pngRes.status).toBe(200);
      expect(pngRes.headers.get("content-type")).toBe("image/png");
      expect(pngRes.headers.get("cache-control")).toContain("public,");
      const bytes = new Uint8Array(await pngRes.arrayBuffer());
      expect(Array.from(bytes.slice(0, 8))).toEqual([137, 80, 78, 71, 13, 10, 26, 10]);
    }

    for (const manifestPath of ["/manifest.webmanifest", "/site.webmanifest"]) {
      const mRes = await app.request(`http://localhost${manifestPath}`, {}, minimalEnv);
      expect(mRes.status).toBe(200);
      expect(mRes.headers.get("content-type")).toContain("application/manifest+json");
      const manifest = (await mRes.json()) as {
        name: string;
        short_name: string;
        start_url: string;
        icons: Array<{ src: string; sizes: string; type: string; purpose?: string }>;
      };
      expect(manifest.short_name).toBe("mcp-nexus");
      expect(manifest.start_url).toBe("/admin");
      expect(manifest.icons.map((i) => i.src)).toEqual([
        "/favicon.svg",
        "/icon-192.png",
        "/icon-512.png",
      ]);
    }
  });

  it("includes favicon, apple-touch-icon, manifest, theme-color, and og:image tags on /admin without external assets", async () => {
    const res = await app.request("http://localhost/admin", {}, minimalEnv);
    expect(res.status).toBe(200);
    const html = await res.text();
    for (const expected of [
      'href="/favicon.svg"',
      'href="/favicon-32x32.png"',
      'href="/favicon.ico"',
      'href="/apple-touch-icon.png"',
      'href="/manifest.webmanifest"',
      'name="theme-color"',
      'property="og:image" content="/icon-512.png"',
      'class="brand-icon',
    ]) {
      expect(html).toContain(expected);
    }
    expect(html).not.toMatch(/<script[^>]+src=/i);
    expect(html).not.toMatch(/<link[^>]+href=["']https?:/i);
  });

  it("exposes unified mcp-nexus icons, title, description, and websiteUrl in MCP initialize serverInfo", async () => {
    const server = createMasterMcpServer(minimalEnv, undefined, "https://gateway.example");
    const client = new Client({ name: "branding-test-client", version: "1.0.0" });
    const [ct, st] = InMemoryTransport.createLinkedPair();
    await server.connect(st);
    await client.connect(ct);

    try {
      const info = client.getServerVersion() as {
        name: string;
        title?: string;
        description?: string;
        websiteUrl?: string;
        icons?: Array<{ src: string; mimeType?: string; sizes?: string[]; theme?: string }>;
      };
      expect(info.name).toBe("mcp-nexus");
      expect(info.title).toBe("mcp-nexus Gateway");
      expect(info.description).toContain("Master MCP Gateway");
      expect(info.websiteUrl).toBe("https://gateway.example");
      expect(info.icons).toBeDefined();
      expect(info.icons?.length).toBe(3);
      expect(info.icons?.some((i) => i.theme === "dark" && i.src.startsWith("data:image/svg+xml,"))).toBe(true);
      expect(info.icons?.some((i) => i.theme === "light" && i.src.startsWith("data:image/svg+xml,"))).toBe(true);
      expect(info.icons?.some((i) => i.src === "https://gateway.example/icon-192.png")).toBe(true);
    } finally {
      await client.close();
      await server.close();
    }
  });
});
