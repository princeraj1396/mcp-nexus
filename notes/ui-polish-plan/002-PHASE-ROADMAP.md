# 002 — UI Polish A–Z Phase Roadmap (`UIP-Phase-01` .. `UIP-Phase-05`)

- **Anchored Baseline:** `BASELINE-08` (`notes/BASELINE/08_UI_POLISH_PRE_UPGRADE_BASELINE_FREEZE.md`)
- **Strict Scope Lock:** `src/admin/ui.ts` ONLY. All backend logic, protocol routes, D1 database schema, and test suites are 100% frozen and untouched.
- **Goal:** Transform the Web Control Panel (`/admin`) into a developer-grade, dual-theme, high-craft console with zero external dependencies and 100% CSP compliance.

---

## Phase 1 (`UIP-Phase-01`) — Dual-Theme Design Tokens, Theme Toggle & Core Typography

- **Addresses:** Finding `UIP-01`, Finding `UIP-07`
- **Scope-Locked File:** `src/admin/ui.ts`
- **Exact Changes:**
  1. **Dual-Theme Design Tokens (`lines 13-35`):**
     - Refactor `:root` to support both Light mode and Dark mode via CSS variables:
       - Dark theme defaults (`[data-theme="dark"]` / auto `prefers-color-scheme: dark`):
         - `--bg: #090d16`, `--surface: #0f172a`, `--surface-subtle: #1e293b`
         - `--border: #26334d`, `--border-strong: #3b4e76`
         - `--text: #f8fafc`, `--text-secondary: #94a3b8`, `--text-muted: #64748b`
         - `--accent: #38bdf8`, `--accent-hover: #0284c7`, `--accent-tint: rgba(56, 189, 248, 0.12)`
       - Light theme defaults:
         - `--bg: #f8fafc`, `--surface: #ffffff`, `--surface-subtle: #f1f5f9`
         - `--border: #e2e8f0`, `--border-strong: #cbd5e1`
         - `--text: #0f172a`, `--text-secondary: #475569`, `--text-muted: #64748b`
         - `--accent: #0284c7`, `--accent-hover: #0369a1`, `--accent-tint: #f0f9ff`
  2. **Theme Switcher Component:**
     - Add Theme Switch button in the Topbar and Sidebar footer with inline SVG icons (Sun ☀️ for switching to light, Moon 🌙 for switching to dark).
     - Store preference in `localStorage.getItem("mcp_nexus_theme")` with automatic system fallback (`window.matchMedia("(prefers-color-scheme: dark)")`).
  3. **Typography & Geometric Scale:**
     - Unify font stacks with fallback to system Neo-Grotesque (`Plus Jakarta Sans, Manrope, -apple-system, sans-serif`).
     - Set consistent border radii (`--radius: 12px`, `--radius-sm: 8px`, `--radius-xs: 5px`).
  4. **Auth & Loading Polish:**
     - Elevate `loading-view`, `login-view`, and `setup-view` cards with smooth theme-aware surface shadows and subtle developer logo SVG.
- **Verification Gate:** `compile_applet`, `lint_applet`, `npm test` (78/78 pass).

---

## Phase 2 (`UIP-Phase-02`) — Redesigned Master Gateway Connection Hub & KPI Metric Strip

- **Addresses:** Finding `UIP-02`, Finding `UIP-03`
- **Scope-Locked File:** `src/admin/ui.ts`
- **Exact Changes:**
  1. **Master Gateway Connection Hub (`lines 378-455`, `lines 920-933`):**
     - Elevate the gateway strip into an authentic developer connection hub:
       - Clean title lockup: "Master MCP Gateway" + live protocol badge ("Active" / "Ready").
       - Monospace endpoint code box with custom mask styling and eye toggle SVG icon.
       - One-click copy button with localized animated feedback: transitions icon to green checkmark + text "Copied!" for 1.8 seconds.
       - Client compatibility pills: subtle unboxed badges indicating `Claude Desktop`, `Cursor`, `Windsurf`, `Cline`.
  2. **Elevated KPI Metric Strip (`lines 457-471`, `lines 940-948`):**
     - Replace the single-line dot text with 4 compact, border-defined stat cards:
       - **Connected Servers** (`#stat-servers`)
       - **Active Groups** (`#stat-groups`)
       - **Cached Tools** (`#stat-tools`)
       - **OAuth Security** (`#stat-oauth`)
     - Each card features large tabular numbers (`font-mono tabular-nums text-xl font-bold`) and quiet metadata labels.
- **Verification Gate:** `compile_applet`, `lint_applet`, `npm test` (78/78 pass).

---

## Phase 3 (`UIP-Phase-03`) — Server Data Grid Architecture, Badges & Action Hierarchy

- **Addresses:** Finding `UIP-04`, Finding `UIP-05`
- **Scope-Locked File:** `src/admin/ui.ts`
- **Exact Changes:**
  1. **Grid Layout & Typography Refinement (`lines 505-586`, `lines 1412-1494`):**
     - Rebalance `.server-row` column widths: `minmax(240px, 1.2fr) 110px 150px 140px 240px`.
     - Alias in crisp semi-bold with host indicator.
     - Group name in a refined quiet tag (`bg: var(--surface-subtle)`).
     - Transport & tools displayed as clean monospace badge (`Streamable HTTP · 5 tools`).
  2. **Structured Auth Status Chips:**
     - Replace raw colored text with structured status chips containing a colored dot indicator:
       - `Bearer Active` (soft emerald dot + label)
       - `OAuth Connected` (soft emerald dot + label)
       - `OAuth Pending` (soft amber dot + label)
       - `OAuth Expired` (soft red dot + label)
       - `No Auth` (soft gray dot + label)
  3. **Action Button Hierarchy:**
     - Structure row actions into:
       - Primary: `Tools` (opens drawer) and `Test` (triggers live sync with spinner).
       - Secondary: `Edit` and `Authorize` / `Re-Auth` (if OAuth).
       - Danger: `Delete` button with quiet red hover state.
  4. **Polished Empty States:**
     - Modern developer-grade empty state with inline SVG graphic, clear explanation, and primary CTA.
- **Verification Gate:** `compile_applet`, `lint_applet`, `npm test` (78/78 pass).

---

## Phase 4 (`UIP-Phase-04`) — Modal Form Ergonomics & Enterprise Slide-Over Drawer

- **Addresses:** Finding `UIP-06`
- **Scope-Locked File:** `src/admin/ui.ts`
- **Exact Changes:**
  1. **Add / Edit Server Modal Polish (`lines 617-668`, `lines 980-1090`):**
     - Smooth modal entrance animation (`fade-in` + `scale(0.98 -> 1)`).
     - Modern form fields with 2px accent focus rings and subtle helper tooltips.
     - Segmented Auth selector with active indicator slider.
     - One-click copy for the OAuth Callback URL with instant inline checkmark feedback.
  2. **Slide-Over Tools & Logs Drawer (`lines 670-738`, `lines 1108-1126`, `lines 1627-1851`):**
     - Smooth right-edge slide-in animation with backdrop blur.
     - **Tools Tab:** JSON schema viewer with formatted syntax background, clean collapsible details, and copy-schema button.
     - **Execution Logs Tab:** Log entries with HTTP status chip (`200 OK`, `ERROR`), latency badge (`42 ms`), agent pill (`[agent: cursor]`), and timestamp.
     - **R2 Output Inspector:** Chunk viewer with paginated chunk counter (`Chunk 1 of 3`) and copy-chunk button.
- **Verification Gate:** `compile_applet`, `lint_applet`, `npm test` (78/78 pass).

---

## Phase 5 (`UIP-Phase-05`) — Mobile Responsiveness, Keyboard Accessibility & Baseline Verification

- **Addresses:** Complete Accessibility, Responsive Touch Targets, Verification
- **Scope-Locked Files:** `src/admin/ui.ts`, `docs/**`, `notes/**`
- **Exact Changes:**
  1. **Mobile Experience ($\le 960\text{px}$):**
     - Responsive mobile drawer for group selection.
     - Touch targets $\ge 44\text{px}$ for all buttons and inputs.
     - Gateway URL box responsive stacking without horizontal scrolling.
  2. **Keyboard & Focus Governance:**
     - Visible focus rings (`:focus-visible`) across all interactive elements.
     - Escape key listener closing all open modals and drawers cleanly.
  3. **Documentation & Manifest Sync:**
     - Update `docs/guides/control-panel-and-oauth.md` to document the new Dark/Light theme toggle, KPI cards, and refined actions.
     - Update `project/logs/` and `project/modules/` with the UI Polish phase records.
     - Run complete verification gate.
- **Verification Gate:** `compile_applet`, `lint_applet`, `npm run build:pages`, `npm test` (78/78), `ZERO_NODE_BUILTINS_OK`, `WRANGLER_PAGES_FUNCTIONS_OK`.

---

## বাংলা সারসংক্ষেপ (A–Z ফেজ রোডম্যাপ)
1. **`UIP-Phase-01`:** ডার্ক ও লাইট ডুয়েল-থিম টোকেন, টপবার/সাইডবারে থিম টগল বাটন এবং বেসিক টাইপোগ্রাফি রিফ্যাক্টর।
2. **`UIP-Phase-02`:** মাস্টার গেটওয়ে হাব রিডিজাইন (ইনলাইন "Copied! ✓" ফিডব্যাক সহ) এবং ৪টি সুবিন্যস্ত KPI স্ট্যাটাস কার্ড।
3. **`UIP-Phase-03`:** সার্ভার ডাটা গ্রিড, স্ট্যাটাস চিপস এবং অ্যাকশন বাটনগুলোকে প্রাইমারি/সেকেন্ডারিতে সাজানো।
4. **`UIP-Phase-04`:** মডাল ফর্মের স্মুথ অ্যানিমেশন এবং ড্রয়ারের JSON স্কিমা ও আর২ লগস ইন্সপেক্টর পলিশ।
5. **`UIP-Phase-05`:** মোবাইল রেসপনসিভনেস, কিবোর্ড এক্সেসিবিলিটি, ডকুমেন্টেশন আপডেট ও চূড়ান্ত ভেরিফিকেশন।
