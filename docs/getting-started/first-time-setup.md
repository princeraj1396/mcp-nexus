# First-Time Local Setup

## 1. Configure Local Secrets (`.dev.vars`)

Copy the example file and replace both placeholders with strong random values:

```bash
cp .dev.vars.example .dev.vars
```

Generate two random 32-byte hex strings (example using `openssl`):

```bash
openssl rand -hex 32   # Use for SECRET_SLUG
openssl rand -hex 32   # Use for ENCRYPTION_KEY
```

Set them in `.dev.vars` (never commit `.dev.vars` to Git):

```ini
SECRET_SLUG=your_generated_secret_slug
ENCRYPTION_KEY=your_generated_encryption_key
```

## 2. Initialize Local D1 Database

Apply `schema.sql` to create the `mcp_servers` and `execution_logs` tables and indexes locally:

```bash
npm run db:init:local
```

## 3. Start the Local Dev Server

```bash
npm run dev
```

## 4. Verify Endpoints

Check the public health endpoint:

```bash
curl -i http://127.0.0.1:8787/health
```

Expected response: `200 OK` with `{"status":"ok","service":"mcp-nexus"}` and security headers (`X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`, `Cache-Control: no-store`).

Confirm an invalid secret slug returns `404`:

```bash
curl -i -X POST http://127.0.0.1:8787/wrong-slug/mcp
```
