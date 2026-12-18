// Shared Web-Standard brand identity, SVG/PNG/ICO icons, Web Manifest & MCP server icon metadata

import {
  APPLE_TOUCH_ICON_PNG_BASE64,
  FAVICON_32_PNG_BASE64,
  FAVICON_ICO_BASE64,
  ICON_192_PNG_BASE64,
  ICON_512_MASKABLE_PNG_BASE64,
} from "./branding-assets";

export const APP_NAME = "mcp-nexus";
export const APP_TITLE = "mcp-nexus Gateway";
export const APP_DESCRIPTION =
  "Master MCP Gateway, Multi-Auth Proxy & Personal Web Control Panel";
export const BRAND_THEME_COLOR_DARK = "#090d16";
export const BRAND_THEME_COLOR_LIGHT = "#0284c7";

/**
 * Primary rounded-squircle brand icon SVG (dark slate badge + luminous sky-blue nexus hexagon).
 * Mirrors the exact geometry rasterized into src/utils/branding-assets.ts.
 */
export const BRAND_ICON_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="64" height="64" role="img" aria-label="mcp-nexus">
  <defs>
    <linearGradient id="mn-bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#0f172a"/>
      <stop offset="100%" stop-color="#090d16"/>
    </linearGradient>
    <linearGradient id="mn-stroke" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#7dd3fc"/>
      <stop offset="100%" stop-color="#0284c7"/>
    </linearGradient>
    <radialGradient id="mn-glow" cx="50%" cy="50%" r="50%">
      <stop offset="0%" stop-color="#38bdf8" stop-opacity="0.32"/>
      <stop offset="100%" stop-color="#38bdf8" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <rect x="2" y="2" width="60" height="60" rx="14" fill="url(#mn-bg)" stroke="url(#mn-stroke)" stroke-opacity="0.36" stroke-width="1.6"/>
  <circle cx="32" cy="32" r="22" fill="url(#mn-glow)"/>
  <g stroke="#38bdf8" stroke-opacity="0.78" stroke-width="3.2" stroke-linecap="round">
    <line x1="32" y1="32" x2="50.2" y2="21.5"/>
    <line x1="32" y1="32" x2="32" y2="53"/>
    <line x1="32" y1="32" x2="13.8" y2="21.5"/>
  </g>
  <polygon points="32,11 50.2,21.5 50.2,42.5 32,53 13.8,42.5 13.8,21.5" fill="none" stroke="url(#mn-stroke)" stroke-width="4.2" stroke-linejoin="round"/>
  <circle cx="50.2" cy="21.5" r="3.6" fill="#7dd3fc"/>
  <circle cx="32" cy="53" r="3.6" fill="#7dd3fc"/>
  <circle cx="13.8" cy="21.5" r="3.6" fill="#7dd3fc"/>
  <circle cx="32" cy="32" r="7.2" fill="url(#mn-stroke)"/>
  <circle cx="32" cy="32" r="2.8" fill="#f0f9ff"/>
</svg>`;

/**
 * High-contrast light-mode icon variant for MCP clients honoring theme: "light".
 */
export const BRAND_ICON_SVG_LIGHT = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="64" height="64" role="img" aria-label="mcp-nexus">
  <defs>
    <linearGradient id="mn-lbg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#f8fafc"/>
      <stop offset="100%" stop-color="#e0f2fe"/>
    </linearGradient>
    <linearGradient id="mn-lstroke" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#0284c7"/>
      <stop offset="100%" stop-color="#0369a1"/>
    </linearGradient>
  </defs>
  <rect x="2" y="2" width="60" height="60" rx="14" fill="url(#mn-lbg)" stroke="#7dd3fc" stroke-width="1.8"/>
  <g stroke="#0284c7" stroke-opacity="0.65" stroke-width="3.2" stroke-linecap="round">
    <line x1="32" y1="32" x2="50.2" y2="21.5"/>
    <line x1="32" y1="32" x2="32" y2="53"/>
    <line x1="32" y1="32" x2="13.8" y2="21.5"/>
  </g>
  <polygon points="32,11 50.2,21.5 50.2,42.5 32,53 13.8,42.5 13.8,21.5" fill="none" stroke="url(#mn-lstroke)" stroke-width="4.2" stroke-linejoin="round"/>
  <circle cx="50.2" cy="21.5" r="3.6" fill="#0284c7"/>
  <circle cx="32" cy="53" r="3.6" fill="#0284c7"/>
  <circle cx="13.8" cy="21.5" r="3.6" fill="#0284c7"/>
  <circle cx="32" cy="32" r="7.2" fill="url(#mn-lstroke)"/>
  <circle cx="32" cy="32" r="2.8" fill="#ffffff"/>
</svg>`;

function toSvgDataUri(svg: string): string {
  const compact = svg.replace(/\s+/g, " ").trim();
  return `data:image/svg+xml,${encodeURIComponent(compact)}`;
}

export const BRAND_ICON_DATA_URI = toSvgDataUri(BRAND_ICON_SVG);
export const BRAND_ICON_LIGHT_DATA_URI = toSvgDataUri(BRAND_ICON_SVG_LIGHT);

/**
 * Generates an inline rounded-squircle SVG badge for the Control Panel UI.
 */
export function renderBrandBadgeSvg(size: number, className = "brand-icon"): string {
  return `<svg class="${className}" width="${size}" height="${size}" viewBox="0 0 64 64" fill="none" aria-hidden="true">
    <rect x="2" y="2" width="60" height="60" rx="14" fill="#0f172a" stroke="#38bdf8" stroke-opacity="0.38" stroke-width="1.8"/>
    <g stroke="#38bdf8" stroke-opacity="0.8" stroke-width="3.2" stroke-linecap="round">
      <line x1="32" y1="32" x2="50.2" y2="21.5"/>
      <line x1="32" y1="32" x2="32" y2="53"/>
      <line x1="32" y1="32" x2="13.8" y2="21.5"/>
    </g>
    <polygon points="32,11 50.2,21.5 50.2,42.5 32,53 13.8,42.5 13.8,21.5" fill="none" stroke="#38bdf8" stroke-width="4.2" stroke-linejoin="round"/>
    <circle cx="50.2" cy="21.5" r="3.6" fill="#7dd3fc"/>
    <circle cx="32" cy="53" r="3.6" fill="#7dd3fc"/>
    <circle cx="13.8" cy="21.5" r="3.6" fill="#7dd3fc"/>
    <circle cx="32" cy="32" r="7.2" fill="#0ea5e9"/>
    <circle cx="32" cy="32" r="2.8" fill="#f0f9ff"/>
  </svg>`;
}

export interface McpServerIcon {
  src: string;
  mimeType?: string;
  sizes?: string[];
  theme?: "light" | "dark";
}

/**
 * Returns MCP Implementation.icons entries using embedded data URIs so every MCP client
 * renders the mcp-nexus logo reliably (even offline or behind secret URL paths), plus
 * optional absolute HTTPS icon URLs when public origin is known.
 */
export function getMcpServerIcons(publicOrigin?: string): McpServerIcon[] {
  const icons: McpServerIcon[] = [
    {
      src: BRAND_ICON_DATA_URI,
      mimeType: "image/svg+xml",
      sizes: ["any"],
      theme: "dark",
    },
    {
      src: BRAND_ICON_LIGHT_DATA_URI,
      mimeType: "image/svg+xml",
      sizes: ["any"],
      theme: "light",
    },
  ];

  if (publicOrigin && /^https?:\/\//i.test(publicOrigin)) {
    const cleanOrigin = publicOrigin.replace(/\/+$/, "");
    icons.push({
      src: `${cleanOrigin}/icon-192.png`,
      mimeType: "image/png",
      sizes: ["192x192"],
    });
  }

  return icons;
}

export interface WebAppManifest {
  name: string;
  short_name: string;
  description: string;
  start_url: string;
  scope: string;
  display: string;
  background_color: string;
  theme_color: string;
  icons: Array<{
    src: string;
    sizes: string;
    type: string;
    purpose?: string;
  }>;
}

export function getWebManifest(): WebAppManifest {
  return {
    name: APP_TITLE,
    short_name: APP_NAME,
    description: APP_DESCRIPTION,
    start_url: "/admin",
    scope: "/",
    display: "standalone",
    background_color: BRAND_THEME_COLOR_DARK,
    theme_color: BRAND_THEME_COLOR_LIGHT,
    icons: [
      {
        src: "/favicon.svg",
        sizes: "any",
        type: "image/svg+xml",
        purpose: "any",
      },
      {
        src: "/icon-192.png",
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icon-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  };
}

const decodedCache = new Map<string, Uint8Array>();

function decodeBase64ToBytes(base64: string): Uint8Array {
  const cached = decodedCache.get(base64);
  if (cached) {
    return cached;
  }
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  decodedCache.set(base64, bytes);
  return bytes;
}

function createStaticAssetResponse(
  body: string | Uint8Array,
  contentType: string,
): Response {
  const payload: BodyInit =
    typeof body === "string" ? body : new Uint8Array(body);
  return new Response(payload, {
    status: 200,
    headers: {
      "Content-Type": contentType,
      "Cache-Control": "public, max-age=86400, immutable",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

export function createBrandSvgResponse(variant: "dark" | "light" = "dark"): Response {
  return createStaticAssetResponse(
    variant === "light" ? BRAND_ICON_SVG_LIGHT : BRAND_ICON_SVG,
    "image/svg+xml; charset=utf-8",
  );
}

export function createFaviconIcoResponse(): Response {
  return createStaticAssetResponse(
    decodeBase64ToBytes(FAVICON_ICO_BASE64),
    "image/x-icon",
  );
}

export function createBrandPngResponse(
  kind: "favicon32" | "apple" | "icon192" | "icon512",
): Response {
  const map: Record<typeof kind, string> = {
    favicon32: FAVICON_32_PNG_BASE64,
    apple: APPLE_TOUCH_ICON_PNG_BASE64,
    icon192: ICON_192_PNG_BASE64,
    icon512: ICON_512_MASKABLE_PNG_BASE64,
  };
  return createStaticAssetResponse(decodeBase64ToBytes(map[kind]), "image/png");
}

export function createWebManifestResponse(): Response {
  return createStaticAssetResponse(
    JSON.stringify(getWebManifest(), null, 2),
    "application/manifest+json; charset=utf-8",
  );
}
