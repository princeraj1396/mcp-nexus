-- D1 SQLite database schema for mcp-nexus

CREATE TABLE IF NOT EXISTS mcp_servers (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  alias TEXT UNIQUE NOT NULL,
  url TEXT NOT NULL,
  transport_type TEXT NOT NULL DEFAULT 'auto',
  encrypted_auth TEXT,
  tools_cache TEXT NOT NULL DEFAULT '[]',
  status TEXT NOT NULL DEFAULT 'active',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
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
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_mcp_servers_alias
  ON mcp_servers (alias);

CREATE INDEX IF NOT EXISTS idx_execution_logs_created_at
  ON execution_logs (created_at);
