# Branding & Icon Setup (`mcp-nexus` Favicons, Web Manifest & MCP Server Icons)

- **Date:** `2026-12-18`
- **Files Created:**
  - `src/utils/branding-assets.ts` (zero-dep raster icon assets: `favicon.ico` 16+32, `favicon-32x32.png`, `apple-touch-icon.png` 180×180, `icon-192.png`, `icon-512.png` maskable)
  - `src/utils/branding.ts` (unified Web-Standard brand constants, dark/light SVG logos, data URIs, `renderBrandBadgeSvg()`, `getMcpServerIcons()`, `getWebManifest()`, and cached response builders)
  - `tests/branding.test.ts` (automated tests for binary PNG/ICO signatures, MIME/Cache headers, `/admin` head tags, and MCP `initialize.serverInfo.icons`)
- **Files Updated:**
  - `src/index.ts` (served `/favicon.svg`, `/favicon-light.svg`, `/favicon.ico`, `/favicon-32x32.png`, `/apple-touch-icon.png`, `/apple-touch-icon-precomposed.png`, `/icon-192.png`, `/icon-512.png`, `/manifest.webmanifest`, `/site.webmanifest` publicly with `Cache-Control: public, max-age=86400, immutable`; preserved `public,` cache headers in `applySecurityHeaders`; passed `publicOrigin` to `createMasterMcpServer`)
  - `src/server.ts` (attached `title`, `description`, `websiteUrl`, and `icons` — dark/light SVG data URIs + `icon-192.png` — to `new McpServer(...)` `Implementation` metadata)
  - `src/admin/ui.ts` (added full `<head>` favicon, Apple touch icon, manifest, light/dark `theme-color`, and OpenGraph tags; replaced all 5 inline auth/sidebar icons with `renderBrandBadgeSvg(...)`)
  - `project/logs/MANIFEST.md`

## Compatibility Guarantee
- Zero Node.js built-ins in `src/`; identical rendering across **Cloudflare Workers**, **Cloudflare Pages** (`dist/_routes.json` already routes `/*` through `functions/[[path]].ts`), and **Node.js `server.ts`**.
- Works even before initial setup (when `SECRET_SLUG` is empty) so browser tabs and bookmarks always display the `mcp-nexus` icon.
- MCP clients receive embedded SVG data URIs (`theme: "dark"` & `theme: "light"`) plus `icon-192.png`, so icons render reliably even offline or behind a secret gateway slug.
