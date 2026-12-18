# UIP-Phase-01 Module Anatomy — Dual-Theme Design System & UI Components

- **Module:** `src/admin/ui.ts`
- **Phase:** `UIP-Phase-01`
- **Scope:** Self-contained Web Control Panel HTML template (`renderAdminPanelHtml()`)

---

## 1. Architectural Architecture

```
                                 ┌────────────────────────┐
                                 │   renderAdminPanelHtml │
                                 └───────────┬────────────┘
                                             │
               ┌─────────────────────────────┼─────────────────────────────┐
               ▼                             ▼                             ▼
       CSS Design Tokens            HTML Shell Markup             Client Theme Engine
  ┌─────────────────────────┐   ┌─────────────────────────┐   ┌─────────────────────────┐
  │ :root (Light Theme)     │   │ .auth-topbar (#auth-tt) │   │ getStoredTheme()        │
  │ [data-theme="dark"]     │   │ #loading-view (.pulse)  │   │ setStoredTheme()        │
  │ prefers-color-scheme    │   │ #setup-view (.logo)     │   │ getSystemTheme()        │
  │ --radius / --shadow     │   │ #login-view (.logo)     │   │ getEffectiveTheme()     │
  │ --accent-text dynamic   │   │ .sidebar (#sidebar-tt)  │   │ applyTheme()            │
  │ transitions: 150ms      │   │ .topbar (#theme-tt)     │   │ toggleTheme()           │
  └─────────────────────────┘   └─────────────────────────┘   └─────────────────────────┘
```

---

## 2. Token Definitions

### Light Theme (`:root`)
- `--bg: #f8fafc` (Slate 50)
- `--surface: #ffffff` (Pure white card surfaces)
- `--surface-subtle: #f1f5f9` (Slate 100 subtle backgrounds)
- `--border: #e2e8f0` (Slate 200 borders)
- `--text: #0f172a` (Slate 900 primary text)
- `--text-secondary: #475569` (Slate 600 secondary text)
- `--accent: #0284c7` (Sky 600 developer accent)
- `--accent-text: #ffffff` (High-contrast button text)

### Dark Theme (`[data-theme="dark"]`)
- `--bg: #090d16` (Deep midnight canvas)
- `--surface: #0f172a` (Slate 900 card surface)
- `--surface-subtle: #17223b` (Rich slate navy hover/subtle state)
- `--border: #26334d` (Subtle boundary borders)
- `--text: #f8fafc` (High-contrast slate 50 text)
- `--text-secondary: #94a3b8` (Muted slate 400 text)
- `--accent: #38bdf8` (Vibrant Sky 400 accent)
- `--accent-text: #090d16` (Dark ink text for maximum readability on bright accent buttons)

---

## 3. Client Theme Engine Components

- **`getStoredTheme()` & `setStoredTheme()`:** Encapsulates `localStorage.getItem("mcp_nexus_theme")` within `try/catch` to guard against sandboxed iframe security exceptions (`SecurityError`).
- **`getSystemTheme()`:** Queries `window.matchMedia("(prefers-color-scheme: dark)")` for zero-configuration native OS appearance alignment.
- **`applyTheme(theme)`:** Sets `document.documentElement.setAttribute("data-theme", theme)`, updates all theme icons (Sun/Moon SVG), and updates button text labels.
- **Initial Execution:** Called synchronously before DOM rendering to eliminate visual theme flickering (FOIT/FOUC).
