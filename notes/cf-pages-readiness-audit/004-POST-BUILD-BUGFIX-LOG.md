# 004 — Post-Build Bugfix Log (`PFR-Patch-01`: Live Build #1 UX & `/admin/` Routing Fix)

- **Patch ID:** `PFR-Patch-01`
- **Date Completed:** `2026-12-17`
- **Trigger:** Live Cloudflare Pages Build #1 QA (`mcp-nexus.pages.dev` screenshots + build log inspection)
- **Strict Scope Lock:** `src/admin/auth.ts`, `src/admin/ui.ts`, `src/index.ts`, `tests/cf-pages.test.ts`, `docs/getting-started/installation.md`, `docs/help/troubleshooting.md`, `project/**`, `notes/**`.

---

## Root Cause Summary (From Build #1 Logs & Screenshots)

1. **`GET /admin/` returned `500 {"error":"Server misconfigured"}`:** `src/index.ts` only mounted `/admin`, so `/admin/` matched `app.use("/:secret/*", ...)` with `secret = "admin"`.
2. **`GET /admin` showed `"Admin Auth Not Configured"` right after Build #1:** `cf-auto-setup.mjs` successfully created D1 (`0873ff3c-6e6c-4259-80c4-a0a9e8c8586a`), R2 (`mcp-nexus-storage`), and secrets/bindings on the Pages project (`20:43:16Z`), which Cloudflare Dashboard attaches on the **next** deployment (Retry / Build #2). Because Build #1's isolate did not yet have `DB`, `ENCRYPTION_KEY`, `SECRET_SLUG`, or `ALLOW_ADMIN_SETUP` attached, `getConfiguredAdminCredentials` fell into `"unconfigured"`.
3. **Browser visits to arbitrary paths during initial setup returned `404`/`500` instead of guiding to `/admin`:** Only `/` redirected browsers to `/admin`.

---

## Implemented Changes & Verification

| Component | Exact Change | Verified By |
| --- | --- | --- |
| `src/admin/auth.ts` | Added `areBindingsPending(env)`, exported `isAdminSetupPending(env)`, conditionally added `bindingsPending: true` to `/api/admin/session` only when Build #1 bindings are absent | `tests/cf-pages.test.ts` + `tests/admin.test.ts` |
| `src/admin/ui.ts` | Added `"Cloudflare Bindings Pending"` guidance copy and `#unconfigured-retry-btn` (`Check Status Again`) in `#unconfigured-view` | `tests/cf-pages.test.ts` + CSP intact |
| `src/index.ts` | Added `/admin/` + `/admin/*` `302 -> /admin` routes; added `isBrowserHtmlNavigation(c)` redirects in `/:secret/*` and `notFound` while `isAdminSetupPending(c.env)` is `true` | `tests/cf-pages.test.ts` (`71/71` total tests) |
| `docs/` & `project/` | Synced test count (`71`), updated `docs/help/troubleshooting.md`, logged `PFR-Patch-01` in `project/logs/` & `project/modules/` | Manifest & doc check |

## বাংলা সারসংক্ষেপ
- লাইভ Cloudflare Pages Build #1 এর স্ক্রিনশট ও লগ অডিট থেকে পাওয়া তিনটি সমস্যা ফিক্স করা হয়েছে:
  1. `/admin/` (trailing slash) ভিজিট করলে এখন সরাসরি `/admin`-এ `302` রিডাইরেক্ট হয় (`500`/`404` দেয় না)।
  2. প্রথমবার অ্যাডমিন অ্যাকাউন্ট সেটআপ বাকি থাকা অবস্থায় (বা Build #1-এ বাইন্ডিং পেন্ডিং থাকলে) ব্রাউজার থেকে যেকোনো URL ভিজিট করলেই `/admin`-এ রিডাইরেক্ট হয়, কিন্তু নন-HTML API/MCP ক্লায়েন্টের জন্য স্টিলথ `404`/`500` রেসপন্স আগের মতোই সুরক্ষিত থাকে।
  3. Build #1-এ D1/secrets এখনো আইসোলেটে যুক্ত না হলে `/admin` স্ক্রিন বিভ্রান্তিকর `"Admin Auth Not Configured"`-এর বদলে `"Cloudflare Bindings Pending"` এবং এক-ক্লিক **Check Status Again** বাটন দেখায়।
