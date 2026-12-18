# UIP-Phase-05 Module Anatomy — Mobile Touch Targets, Accessibility & Responsive Breakpoints

- **Module:** `src/admin/ui.ts`
- **Phase:** `UIP-Phase-05`
- **Scope:** Mobile Ergonomics, Focus Visible States, Keyboard Event Handlers, and Responsive Breakpoints within `renderAdminPanelHtml()`

---

## 1. Responsive Breakpoint Anatomy

```
Desktop (> 960px)            Tablet / Small Laptop (641px - 960px)      Mobile Phones (<= 640px)
┌─────────────────────────┐  ┌──────────────────────────────────────┐   ┌───────────────────────────┐
│ Sidebar (220px fixed)   │  │ Single Column Layout                 │   │ Single Column Layout      │
│ Workspace (grid rows)   │  │ .sidebar -> display: none            │   │ .kpi-grid -> 1fr (stacked)│
│ KPI Grid (4 columns)    │  │ .mobile-groups -> horizontal scroll  │   │ .row-actions -> 2-col grid│
│ Server Data Grid (5 col)│  │ KPI Grid -> 2 columns                │   │ .modal-footer -> reversed │
│ Modal (600px centered)  │  │ Server Rows -> stacked cards         │   │ .drawer -> 100% width     │
│ Drawer (580px width)    │  │ Buttons -> min-height: 44px          │   │ Touch targets >= 44px     │
└─────────────────────────┘  └──────────────────────────────────────┘   └───────────────────────────┘
```

---

## 2. Component Specifications

### 2.1 Mobile Touch Targets ($\ge 42-44\text{px}$)
- **Row Actions:** `.row-actions { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; width: 100%; }` and `.row-actions .btn { min-height: 44px; justify-content: center; }`
- **Segmented Filter Buttons:** `.seg-btn { flex: 1; min-height: 44px; padding: 8px 10px; justify-content: center; }`
- **Mobile Group Chips:** `.group-btn { min-height: 42px; padding: 8px 14px; }`
- **Modal Submission Buttons:** `.modal-footer { flex-direction: column-reverse; gap: 8px; }` with `.modal-footer .btn { width: 100%; min-height: 44px; }`
- **Form Controls:** `.input, .select { min-height: 44px; font-size: 14px; }`

### 2.2 Keyboard Accessibility (`:focus-visible`)
- **Global Selector:** `button:focus-visible, input:focus-visible, select:focus-visible, textarea:focus-visible, a:focus-visible, .btn:focus-visible, .seg-btn:focus-visible, .group-btn:focus-visible, .theme-toggle:focus-visible`
- **Focus Ring Definition:** `outline: 2px solid var(--accent); outline-offset: 2px; box-shadow: 0 0 0 3px var(--accent-subtle);`
- **Non-Distractive:** Only activates on keyboard navigation (`Tab` / Arrow keys), keeping mouse and touch clicks clean.

### 2.3 Global Keyboard Event Handlers
- **Key Detection:** `ev.key === "Escape" || ev.key === "Esc"`
- **Active Overlay Detection:**
  - `serverOpen = !el("server-modal-backdrop").classList.contains("hidden")`
  - `deleteOpen = !el("delete-modal-backdrop").classList.contains("hidden")`
  - `drawerOpen = !el("drawer-backdrop").classList.contains("hidden")`
- **Action:** Calls `ev.preventDefault()` and closes the open overlay cleanly.
