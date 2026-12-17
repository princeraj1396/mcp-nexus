# First-Time Local Setup (Node.js & Wrangler)

## 1. Configure Local Secrets (`.env` / `.dev.vars`)

Copy the example configuration file and replace the secret values:

```bash
cp .env.example .env
```

Generate random secrets (`SECRET_SLUG`, `ENCRYPTION_KEY`, and `ADMIN_PASSWORD`):

```bash
openssl rand -hex 32   # Use for SECRET_SLUG
openssl rand -hex 32   # Use for ENCRYPTION_KEY
```

Optionally enable atomic local persistence for Node dev restarts:

```ini
SECRET_SLUG=your_generated_secret_slug
ENCRYPTION_KEY=your_generated_encryption_key
ADMIN_USERNAME=admin
ADMIN_PASSWORD=your_strong_admin_password
MCP_NEXUS_DATA_FILE=.data/mcp-nexus-state.json
```

*(Note: If `ADMIN_PASSWORD` is omitted in Node dev mode, `/admin` displays a one-time First-Run Setup screen.)*

## 2. Start the Local Server

```bash
npm run dev
```

This launches the Gateway & Web Control Panel on `http://0.0.0.0:3000`. Open `http://localhost:3000` in your browser to reach `/admin`.

## 3. Verify Endpoints

```bash
curl -i http://127.0.0.1:3000/health
curl -i -X POST http://127.0.0.1:3000/wrong-slug/mcp
```

Expected: `200 OK` on `/health`, `404 {"error":"Not found"}` on invalid secret slugs, and `302 -> /admin` on browser `Accept: text/html` requests to `/`.
