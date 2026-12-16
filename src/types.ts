// TypeScript interfaces & Cloudflare Env bindings

export const APP_VERSION = "1.0.0";

export interface Env {
  DB: D1Database;
  STORAGE: R2Bucket;
  SECRET_SLUG: string;
  ENCRYPTION_KEY: string;
}

export type TransportType = "streamable-http" | "sse" | "auto";

export interface CachedToolSchema {
  name: string;
  description?: string;
  inputSchema: Record<string, unknown>;
}

export interface McpServerRecord {
  id: number;
  alias: string;
  url: string;
  transport_type: TransportType;
  encrypted_auth: string | null;
  tools_cache: string;
  status: string;
  created_at: string;
  updated_at: string;
}

export interface McpServerPublicInfo {
  id: number;
  alias: string;
  url: string;
  transport_type: TransportType;
  has_auth: boolean;
  tools: CachedToolSchema[];
  status: string;
  created_at: string;
  updated_at: string;
}

export interface ExecutionLogInput {
  alias: string;
  tool_name: string;
  status: "success" | "error";
  duration_ms?: number | null;
  r2_output_key?: string | null;
  error_message?: string | null;
}

export interface ProxyToolCallResult {
  content: unknown;
  isError?: boolean;
  rawText: string;
}
