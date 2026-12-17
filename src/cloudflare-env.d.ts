// Minimal Cloudflare D1 & R2 type shims for Node.js runtime compatibility

interface D1Meta {
  changes?: number;
  duration?: number;
  last_row_id?: number;
  served_by?: string;
  [key: string]: unknown;
}

interface D1Result<T = unknown> {
  results?: T[];
  success: boolean;
  meta: D1Meta;
  error?: string;
}

interface D1PreparedStatement {
  bind(...values: unknown[]): D1PreparedStatement;
  first<T = unknown>(colName?: string): Promise<T | null>;
  run<T = unknown>(): Promise<D1Result<T>>;
  all<T = unknown>(): Promise<D1Result<T>>;
}

interface D1Database {
  prepare(query: string): D1PreparedStatement;
}

interface R2PutOptions {
  httpMetadata?: {
    contentType?: string;
    [key: string]: unknown;
  };
  customMetadata?: Record<string, string>;
}

interface R2ObjectBody {
  size: number;
  body?: {
    cancel(): Promise<void>;
  } | null;
  text(): Promise<string>;
}

interface R2Bucket {
  put(
    key: string,
    value: string | ArrayBuffer | ArrayBufferView | ReadableStream | Blob | null,
    options?: R2PutOptions,
  ): Promise<unknown>;
  get(key: string): Promise<R2ObjectBody | null>;
}
