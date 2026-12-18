// TypeScript interfaces & Cloudflare Env bindings

export const APP_VERSION = "1.0.0";

export interface Env {
  DB: D1Database;
  STORAGE: R2Bucket;
  SECRET_SLUG: string;
  ENCRYPTION_KEY: string;
  ADMIN_USERNAME?: string;
  ADMIN_PASSWORD?: string;
  ALLOW_ADMIN_SETUP?: string;
}

export type TransportType = "streamable-http" | "sse" | "auto";

export type AuthType = "none" | "bearer" | "oauth2";

export type OAuth2GrantType = "authorization_code" | "client_credentials";

export type OAuthStatus =
  | "not_applicable"
  | "pending"
  | "connected"
  | "expired";

export interface OAuth2Config {
  grantType: OAuth2GrantType;
  authorizationUrl?: string;
  tokenUrl: string;
  clientId: string;
  clientSecret?: string;
  scopes?: string;
}

export interface OAuth2TokenBundle {
  accessToken: string;
  refreshToken?: string;
  tokenType?: string;
  expiresAt?: string | null;
  scope?: string;
}

export interface CachedToolSchema {
  name: string;
  description?: string;
  inputSchema: Record<string, unknown>;
}

export interface McpServerRecord {
  id: number;
  alias: string;
  short_id?: string | null;
  group_name?: string;
  description?: string;
  ai_instruction?: string;
  url: string;
  transport_type: TransportType;
  auth_type?: AuthType;
  encrypted_auth: string | null;
  encrypted_oauth_config?: string | null;
  encrypted_oauth_tokens?: string | null;
  oauth_expires_at?: string | null;
  tools_cache: string;
  status: string;
  created_at: string;
  updated_at: string;
}

export interface McpServerPublicInfo {
  id: number;
  alias: string;
  short_id: string;
  group_name: string;
  description: string;
  ai_instruction: string;
  url: string;
  transport_type: TransportType;
  auth_type: AuthType;
  has_auth: boolean;
  oauth_status: OAuthStatus;
  oauth_expires_at: string | null;
  tools: CachedToolSchema[];
  status: string;
  created_at: string;
  updated_at: string;
}

export interface McpGroupSummary {
  name: string;
  count: number;
  description?: string;
  ai_instruction?: string;
}

export interface McpGroupRecord {
  name: string;
  description: string;
  ai_instruction: string;
  created_at: string;
  updated_at: string;
}

export interface GatewaySettingRecord {
  key: string;
  value: string;
  updated_at: string;
}

export interface ExecutionLogInput {
  alias: string;
  tool_name: string;
  status: "success" | "error";
  duration_ms?: number | null;
  r2_output_key?: string | null;
  error_message?: string | null;
  agent_name?: string | null;
}

export interface ExecutionLogRecord {
  id: number;
  alias: string;
  tool_name: string;
  status: "success" | "error";
  duration_ms: number | null;
  r2_output_key: string | null;
  error_message: string | null;
  agent_name?: string;
  created_at: string;
}

export interface McpAgentContext {
  agentName?: string;
  readOnly?: boolean;
  allowedGroups?: string[];
  masterInstruction?: string;
}

export interface OAuthStateRecord {
  state: string;
  alias: string;
  code_verifier: string;
  redirect_uri: string;
  expires_at: string;
  created_at?: string;
}

export interface ProxyToolCallResult {
  content: unknown;
  isError?: boolean;
  rawText: string;
}

export interface AdminConfigRecord {
  id: number;
  username: string;
  password_hash: string;
  created_at: string;
  updated_at: string;
}
