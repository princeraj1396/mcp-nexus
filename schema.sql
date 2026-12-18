-- D1 SQLite database schema for mcp-nexus

CREATE TABLE IF NOT EXISTS mcp_servers (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  alias TEXT UNIQUE NOT NULL,
  short_id TEXT UNIQUE,
  group_name TEXT NOT NULL DEFAULT 'General',
  description TEXT NOT NULL DEFAULT '',
  ai_instruction TEXT NOT NULL DEFAULT '',
  url TEXT NOT NULL,
  transport_type TEXT NOT NULL DEFAULT 'auto',
  auth_type TEXT NOT NULL DEFAULT 'none',
  encrypted_auth TEXT,
  encrypted_oauth_config TEXT,
  encrypted_oauth_tokens TEXT,
  oauth_expires_at TEXT,
  tools_cache TEXT NOT NULL DEFAULT '[]',
  status TEXT NOT NULL DEFAULT 'active',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS mcp_groups (
  name TEXT PRIMARY KEY,
  description TEXT NOT NULL DEFAULT '',
  ai_instruction TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS gateway_settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL DEFAULT '',
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS execution_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  alias TEXT NOT NULL,
  tool_name TEXT NOT NULL,
  status TEXT NOT NULL,
  duration_ms INTEGER,
  r2_output_key TEXT,
  error_message TEXT,
  agent_name TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS oauth_states (
  state TEXT PRIMARY KEY,
  alias TEXT NOT NULL,
  code_verifier TEXT NOT NULL,
  redirect_uri TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_mcp_servers_alias
  ON mcp_servers (alias);

CREATE UNIQUE INDEX IF NOT EXISTS idx_mcp_servers_short_id
  ON mcp_servers (short_id);

CREATE INDEX IF NOT EXISTS idx_mcp_servers_group
  ON mcp_servers (group_name);

CREATE INDEX IF NOT EXISTS idx_execution_logs_created_at
  ON execution_logs (created_at);

CREATE INDEX IF NOT EXISTS idx_oauth_states_expires_at
  ON oauth_states (expires_at);

CREATE TABLE IF NOT EXISTS admin_config (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  username TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
