# UIP-Phase-04 Module Anatomy — Modal Form Ergonomics & Enterprise Slide-Over Drawer

- **Module:** `src/admin/ui.ts`
- **Phase:** `UIP-Phase-04`
- **Scope:** Modal Dialogs, Slide-Over Inspector Drawer, Schema Preformatting & Quick-Copy Utility Actions within `renderAdminPanelHtml()`

---

## 1. Architectural Architecture

```
                       ┌───────────────────────────────┐
                       │     Admin UI Interactions     │
                       └───────────────┬───────────────┘
                                       │
            ┌──────────────────────────┴──────────────────────────┐
            ▼                                                     ▼
┌───────────────────────────────┐             ┌───────────────────────────────────────┐
│     Modal Dialog Systems      │             │       Slide-Over Drawer System        │
├───────────────────────────────┤             ├───────────────────────────────────────┤
│ • .backdrop (@keyframes)      │             │ • .drawer-backdrop (blur: 4px)        │
│ • .modal (scale + translateY) │             │ • .drawer (slide-in: 220ms bezier)    │
│ • .form-section-title labels  │             │ • #drawer-tools-pane (.tool-head)     │
│ • #copy-callback-btn (1.8s)   │             │   - [Copy Schema] -> JSON copy        │
└───────────────────────────────┘             │ • #drawer-logs-pane (.status-chip)    │
                                              │ • .r2-viewer (.r2-head)               │
                                              │   - [Copy Payload] -> Chunk copy      │
                                              └───────────────────────────────────────┘
```

---

## 2. Component Specifications

### 2.1 Physics-Based Entrance Transitions
- **Backdrop (`.backdrop`, `.drawer-backdrop`):** `animation: backdrop-in 150ms ease-out;`
- **Modal Dialog (`.modal`):** `animation: modal-in 180ms cubic-bezier(0.16, 1, 0.3, 1);` from `scale(0.97) translateY(-6px)` to `scale(1) translateY(0)`.
- **Slide-Over Drawer (`.drawer`):** `animation: drawer-in 220ms cubic-bezier(0.16, 1, 0.3, 1);` from `translateX(100%)` to `translateX(0)`.
- **Backdrop Frosted Blur:** `backdrop-filter: blur(4px); -webkit-backdrop-filter: blur(4px);` on drawer backdrop for enterprise depth.

### 2.2 Form Section Headers (`.form-section-title`)
- **Visual Typography:** `font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.05em; color: var(--text-tertiary);`
- **Separation:** `border-bottom: 1px dashed var(--border); margin: 12px 0 6px; padding-bottom: 4px;`
- **Sections:**
  1. `General Configuration` (Alias, Group)
  2. `Remote Endpoint & Transport` (Remote MCP URL, Transport, Description)
  3. `Authentication & Security` (Authentication Mode, Bearer Token, OAuth 2.0 Credentials)

### 2.3 Code Schema Preformatting (`.schema-pre`)
- **Readability:** `padding: 12px 14px; border-radius: var(--radius-sm); font-family: var(--font-mono); font-size: 12px; line-height: 1.5;`
- **Overflow & Scrollbars:** `max-height: 380px; overflow-y: auto; white-space: pre-wrap; word-break: break-word;` with custom 6px webkit scrollbar thumb.

### 2.4 Quick Copy Actions with 1.8s Animated Feedback
- **Tool Schema (`.tool-head > button`):** Formats tool JSON and writes to clipboard with `CHECK_ICON_SVG + " Copied!"` state and toast notification.
- **R2 Chunk (`.r2-head > button`):** Copies raw payload string to clipboard with checkmark state.
- **OAuth Callback (`#copy-callback-btn`):** Copies redirect URI with checkmark feedback.
