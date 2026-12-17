# CFP-Phase-04 — Build Scripts & Env Templates Anatomy

- **Phase:** `CFP-Phase-04`
- **Covered Files:** `package.json`, `.env.example`, `.dev.vars.example`

---

## 1. `package.json` Scripts
- **`cf:setup`:** Runs `scripts/cf-auto-setup.mjs` standalone to provision/verify D1, R2, schema, bindings, and `wrangler.pages.toml`.
- **`build:pages`:** Intended as the Cloudflare Pages Build Command (`node scripts/cf-auto-setup.mjs && node scripts/cf-build-pages.mjs && tsc --noEmit`), performing auto-setup (or safe skip), `dist/_routes.json` creation without `index.html`, and full TypeScript validation.
- **`deploy:pages`:** Chains `build:pages` with `npx wrangler pages deploy dist --config wrangler.pages.toml` so Pages uses the generated `wrangler.pages.toml` without colliding with root Worker `wrangler.toml`.

## 2. `.env.example` & `.dev.vars.example`
- Documents `ALLOW_ADMIN_SETUP=true` (D1-persisted first-run `/admin` setup) alongside optional `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`, `CF_PAGES_PROJECT`, `CF_D1_DATABASE_NAME`, and `CF_R2_BUCKET_NAME`.
