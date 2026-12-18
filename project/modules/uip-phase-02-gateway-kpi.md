# UIP-Phase-02 Module Anatomy — Master Gateway Connection Hub & KPI Metric Grid

- **Module:** `src/admin/ui.ts`
- **Phase:** `UIP-Phase-02`
- **Scope:** Gateway Connection Hub and KPI Metric Cards within `renderAdminPanelHtml()`

---

## 1. Architectural Architecture

```
                           ┌───────────────────────────┐
                           │      .workspace           │
                           └─────────────┬─────────────┘
                                         │
                 ┌───────────────────────┴───────────────────────┐
                 ▼                                               ▼
     .gateway-bar.gateway-hub                                 .kpi-grid
 ┌───────────────────────────────┐              ┌─────────────────────────────────┐
 │ .gateway-hub-header           │              │ .kpi-card: Connected Servers    │
 │   - "Master MCP Gateway"      │              │   #stat-servers · "Registered"  │
 │   - .gw-status-badge (Ready)  │              ├─────────────────────────────────┤
 │   - Protocol tabs (mcp/sse)   │              │ .kpi-card: Active Groups        │
 ├───────────────────────────────┤              │   #stat-groups · "Namespaces"   │
 │ .gateway-url-row              │              ├─────────────────────────────────┤
 │   - #gateway-url-display      │              │ .kpi-card: Cached Tools         │
 │   - #toggle-secret-btn (eye)  │              │   #stat-tools · "Ready"         │
 │   - #copy-gateway-btn (copy)  │              ├─────────────────────────────────┤
 ├───────────────────────────────┤              │ .kpi-card: OAuth Security       │
 │ .gateway-hub-footer           │              │   #stat-oauth · #stat-oauth-bdg │
 │   - Client Compatibility:     │              │   (Encrypted / Action Needed)   │
 │     Claude, Cursor, Windsurf  │              └─────────────────────────────────┘
 └───────────────────────────────┘
```

---

## 2. Component Specifications

### 2.1 Master Gateway Connection Hub (`.gateway-bar.gateway-hub`)
- **Container:** Elevated surface with `--shadow-sm`, subtle border `--border`, and `--radius: 12px`.
- **Live Status Indicator:** Inline badge with pulsing status dot (`.status-dot` in emerald `--success`).
- **Endpoint Box (`#gateway-url-display`):** Monospace font with `user-select: all`, automatic secret slug masking (`••••••••`), and border highlighting.
- **Copy Feedback Engine:** One-click copy transitions `#copy-gateway-btn` into `.btn-copied` state with checkmark SVG (`CHECK_ICON_SVG`) and reverts after 1800ms.
- **Client Badges:** Subtle pill badges for popular AI coding agents (`Claude Desktop`, `Cursor`, `Windsurf`, `Cline`, `Continue`, `OpenAI Agents`).

### 2.2 KPI Metric Cards Grid (`.kpi-grid`)
- **Structure:** 4 independent metric cards with hover elevation (`--shadow` and `--border-strong`).
- **Typography:** Large 24px bold monospace figures (`.kpi-value`) with uppercase micro-labels (`.kpi-label`).
- **Dynamic Badge State:** `#stat-oauth-badge` automatically shifts between:
  - `Encrypted` (soft emerald) when pending OAuth count is 0.
  - `Action Needed` (soft amber) when pending OAuth count is $\ge 1$.
- **Breakpoints:**
  - $> 960\text{px}$: 4 columns (`repeat(4, 1fr)`)
  - $\le 960\text{px}$: 2 columns (`repeat(2, 1fr)`)
  - $\le 540\text{px}$: 1 column (`1fr`)
