# 004 — UI Error Handling & Resilience Matrix

- **Audited Baseline:** `BASELINE-08`
- **Scope:** Web Control Panel UI (`src/admin/ui.ts`)
- **Purpose:** Comprehensive register of every client-side UI error boundary currently active, paired with the targeted resilience guards planned for `UIP-Phase-01` .. `UIP-Phase-05`.

---

## Part 1 — UI Error Handling Already Active (`BASELINE-08`)

| Area | Code Location | Trigger Condition | Current Behavior |
| --- | --- | --- | --- |
| **Session Expiration Guard** | `src/admin/ui.ts:1201-1205` | Background API call returns HTTP `401` | Switches to `login-view`, renders "Your session expired. Please sign in again.", and resets state. |
| **API Error Formatter** | `src/admin/ui.ts:1206-1210` | API returns non-OK status code | Extracts `data.details` array or `data.error` string cleanly, throwing human-readable error. |
| **Clipboard Fallback (Gateway URL)** | `src/admin/ui.ts:1928-1935` | `navigator.clipboard.writeText` fails or lacks permission | Unmasks secret URL box automatically (`state.showSecretUrl = true`) and displays toast: "Copy from the visible URL box." |
| **OAuth Popup Blocked Guard** | `src/admin/ui.ts:1524-1532` | Browser popup blocker suppresses `window.open` | Detects `!popup`, renders `#oauth-fallback-banner` with direct authorization link, and shows toast notice. |
| **Password Match Validation** | `src/admin/ui.ts:1860-1863` | Password and Confirm fields mismatch in setup | Prevents submission, sets `#setup-error` banner, and focuses field. |
| **Toast Queue Cap** | `src/admin/ui.ts:1157-1160` | Rapid multiple actions fire toasts | Caches and removes older toasts so maximum 2 toasts exist on screen at once. |
| **Unconfigured / Bindings Pending** | `src/admin/ui.ts:1221-1234` | Cold-start Cloudflare Pages pending bindings | Detects `bindingsPending: true`, displays Cloudflare instructions, and provides "Check Status Again" button. |

---

## Part 2 — Error Handling & Resilience Additions Planned (`UIP-Phase-01` .. `UIP-Phase-05`)

| Planned ID | Target Phase | Scenario | Planned Safe Behavior |
| --- | --- | --- | --- |
| **`ERR-UIP-01`** | `UIP-Phase-01` | Private browsing mode or iframe sandboxing throws `SecurityError` on `localStorage.setItem` | Wrap theme read/write in a safe `try/catch` helper with in-memory fallback; UI continues seamlessly without throwing unhandled exceptions. |
| **`ERR-UIP-02`** | `UIP-Phase-02` | Clipboard API fails or is denied on "Copy URL" | Transition copy button to "Select & Copy" state, auto-select text in the box, and trigger `document.execCommand('copy')` as secondary fallback. |
| **`ERR-UIP-03`** | `UIP-Phase-03` | Remote MCP returns tool schemas with empty properties, null types, or circular JSON | In `renderToolsPane`, wrap schema parsing in a safe try-catch; if malformed, render a formatted warning tag rather than throwing a render exception. |
| **`ERR-UIP-04`** | `UIP-Phase-04` | Clipboard API fails on OAuth Callback URL copy button | Fall back to `input.select()` + `document.execCommand("copy")` so users on restrictive browsers can still copy in 1 click. |
| **`ERR-UIP-05`** | `UIP-Phase-04` | User opens both a modal and the drawer simultaneously via keyboard navigation | Enforce modal/drawer mutually exclusive dismissal so only the top-most overlay is open, and `Escape` closes the top-most surface cleanly. |
| **`ERR-UIP-06`** | `UIP-Phase-05` | Narrow mobile screens (< 360px) with very long server aliases or URLs | Enforce CSS `text-overflow: ellipsis; overflow: hidden; min-width: 0;` across all table and modal flex items to prevent horizontal viewport break. |
