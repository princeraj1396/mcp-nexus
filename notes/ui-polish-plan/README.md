# notes/ui-polish-plan/ — Overview

This directory contains pre-change planning, forensic audit reports, design roadmaps, and implementation logs for polishing the `mcp-nexus` Web Control Panel (`src/admin/ui.ts`).

## Rules & Constraints
1. **Scope Lock:** Strict UI-Only scope lock. Only `src/admin/ui.ts` and its accompanying styling/rendering may be modified during UI polish phases.
2. **CSP Preservation:** Zero external CSS, fonts, or scripts. All styling, SVG icons, and logic must be self-contained within `renderAdminPanelHtml()` adhering to `ADMIN_PANEL_CSP`.
3. **Zero Runtime / Backend Breakage:** All REST API endpoints (`/api/admin/*`), OAuth callbacks (`/api/oauth/callback`), session cookies, and MCP gateway protocol routes must remain 100% untouched.
