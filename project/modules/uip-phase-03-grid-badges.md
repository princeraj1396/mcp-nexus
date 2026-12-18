# UIP-Phase-03 Module Anatomy — Server Data Grid, Badges & Action Hierarchy

- **Module:** `src/admin/ui.ts`
- **Phase:** `UIP-Phase-03`
- **Scope:** Server List Data Grid, Semantic Badges, and Row Action Hierarchy within `renderAdminPanelHtml()`

---

## 1. Architectural Architecture

```
                               ┌───────────────────────────┐
                               │     renderServersList     │
                               └─────────────┬─────────────┘
                                             │
      ┌──────────────────────┬───────────────┴───────────────┬──────────────────────┐
      ▼                      ▼                               ▼                      ▼
 .srv-primary           .group-tag                     .status-chip            .row-actions
┌──────────────┐     ┌──────────────┐             ┌─────────────────────┐   ┌───────────────────┐
│ .srv-alias   │     │ General      │             │ .chip-dot (6px dot) │   │ [Test] (.btn-sm)  │
│ .srv-url     │     │ Work         │             │ .chip-text          │   │ [Tools] (.btn-sm) │
│ .srv-desc    │     │ Productivity │             │ (Bearer Active,     │   │ [Edit] (.btn-gh)  │
└──────────────┘     └──────────────┘             │  OAuth Connected,   │   │ [Delete] (.btn-del│
                                                  │  OAuth Pending)     │   └───────────────────┘
                                                  └─────────────────────┘
```

---

## 2. Component Specifications

### 2.1 Grid Layout (`.server-row`)
- **Desktop Specification:** `display: grid; grid-template-columns: minmax(220px, 1.2fr) 110px 150px 145px 250px; align-items: center; gap: 14px;`
- **Mobile Specification ($\le 960\text{px}$):** Collapses to single column (`1fr`) with stacked metadata and wrapped action buttons.
- **Hover Transition:** Smooth background color transition using `var(--surface-subtle)`.

### 2.2 Semantic Auth Chips (`.status-chip`)
- Embedded 6px circular dot indicator (`.chip-dot`) paired with clear text label (`.chip-text`).
- Distinct styling per state:
  - `.status-chip-ok`: `var(--success-tint)` + `var(--success)`.
  - `.status-chip-warn`: `var(--warn-tint)` + `var(--warn)`.
  - `.status-chip-danger`: `var(--danger-tint)` + `var(--danger)`.
  - `.status-chip-muted`: `var(--surface-subtle)` + `var(--text-muted)`.

### 2.3 Row Actions Hierarchy (`.row-actions`)
- Primary utilities (`Test`, `Tools`) utilize compact `.btn.btn-sm` for immediate accessibility.
- Primary CTA (`Authorize`) is highlighted with `.btn-primary` when action is needed.
- Danger action (`Delete`) uses `.btn-delete`, remaining quiet gray until hovered, preventing accidental clicks while maintaining clear intent.
