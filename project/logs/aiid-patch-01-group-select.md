# AIID-Patch-01 — Add/Edit MCP Server Group Dropdown (`<select>`)

- **Date:** `2026-12-18`
- **Files Changed:** `src/admin/ui.ts`, `tests/ai-identity.test.ts`, `docs/guides/control-panel-and-oauth.md`
- **Issue Reported:** In the **Add MCP Server** popup, the **Group** field was an `<input type="text" list="group-suggestions">` text box with `<datalist>`, so added groups could not be selected via a real dropdown menu.
- **Fix Applied:**
  - Replaced `#srv-group` with a native styled `<select id="srv-group" class="select">` matching the **Transport** dropdown.
  - Replaced `renderGroupDatalist()` with `renderGroupSelect(selectedValue)`, populating `General` plus every actual added group from `state.groups` (and preserving any custom `selectedValue` when editing legacy servers), without fabricating unused placeholder groups (`DevTools`/`Productivity`).
  - Called `renderGroupSelect(...)` inside `openServerModal()` for both `"create"` and `"edit"` modes before selecting the value.
  - Added UI test assertions in `tests/ai-identity.test.ts` verifying `<select id="srv-group"` is present and `list="group-suggestions"` is removed.
