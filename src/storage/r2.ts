// Cloudflare R2 handler for offloading large tool outputs

export const LARGE_OUTPUT_THRESHOLD = 15000;
export const MAX_R2_READ_BYTES = 10 * 1024 * 1024; // 10 MiB

const PREVIEW_LENGTH = 2000;
const DEFAULT_READ_LIMIT = 12000;
const MAX_READ_LIMIT = 15000;
const OUTPUTS_PREFIX = "outputs/";
const SAFE_OUTPUT_KEY_REGEX = /^outputs\/[a-zA-Z0-9_-][a-zA-Z0-9._-]*$/;

function sanitizeKeySegment(segment: string): string {
  const cleaned = segment
    .replace(/[^a-zA-Z0-9_-]/g, "_")
    .replace(/_+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 64);

  return cleaned.length > 0 ? cleaned : "unknown";
}

function validateOutputKey(key: string): void {
  let decodedKey = key;
  try {
    decodedKey = decodeURIComponent(key);
  } catch {
    throw new Error(`Invalid R2 object key "${key}": malformed percent-encoding.`);
  }

  if (
    !key ||
    !SAFE_OUTPUT_KEY_REGEX.test(key) ||
    !SAFE_OUTPUT_KEY_REGEX.test(decodedKey) ||
    key.includes("..") ||
    decodedKey.includes("..") ||
    key.includes("%")
  ) {
    throw new Error(
      `Invalid R2 object key "${key}". Key must start with "${OUTPUTS_PREFIX}" and contain only safe filename characters without traversal sequences.`,
    );
  }
}

export type OffloadResult =
  | { offloaded: false; text: string }
  | { offloaded: true; key: string; summaryText: string };

export async function offloadLargeOutputIfNeeded(
  bucket: R2Bucket,
  alias: string,
  toolName: string,
  rawText: string,
): Promise<OffloadResult> {
  if (rawText.length <= LARGE_OUTPUT_THRESHOLD) {
    return { offloaded: false, text: rawText };
  }

  const safeAlias = sanitizeKeySegment(alias);
  const safeToolName = sanitizeKeySegment(toolName);
  const uniqueSuffix = crypto.randomUUID().slice(0, 8);
  const key = `${OUTPUTS_PREFIX}${Date.now()}-${safeAlias}-${safeToolName}-${uniqueSuffix}.txt`;

  await bucket.put(key, rawText, {
    httpMetadata: {
      contentType: "text/plain; charset=utf-8",
    },
    customMetadata: {
      alias: safeAlias,
      toolName: safeToolName,
      charLength: String(rawText.length),
    },
  });

  const preview = rawText.slice(0, PREVIEW_LENGTH);
  const summaryText = [
    `[Output Offloaded to R2] Tool output exceeded ${LARGE_OUTPUT_THRESHOLD.toLocaleString("en-US")} characters (${rawText.length.toLocaleString("en-US")} total characters).`,
    `R2 Key: ${key}`,
    `To read further chunks, call read_r2_output with: { "key": "${key}", "offset": ${PREVIEW_LENGTH} }`,
    "",
    `--- Preview (first ${PREVIEW_LENGTH} characters) ---`,
    preview,
  ].join("\n");

  return {
    offloaded: true,
    key,
    summaryText,
  };
}

export interface ReadR2OutputResult {
  key: string;
  totalLength: number;
  offset: number;
  returnedLength: number;
  hasMore: boolean;
  nextOffset: number | null;
  content: string;
}

export async function readR2Output(
  bucket: R2Bucket,
  key: string,
  offset = 0,
  limit = DEFAULT_READ_LIMIT,
): Promise<ReadR2OutputResult> {
  validateOutputKey(key);

  const object = await bucket.get(key);
  if (object === null) {
    throw new Error(`R2 object not found for key "${key}".`);
  }

  if (typeof object.size === "number" && object.size > MAX_R2_READ_BYTES) {
    void object.body?.cancel();
    throw new Error(
      `R2 object "${key}" is too large to read safely in Worker memory (${object.size.toLocaleString("en-US")} bytes exceeds ${MAX_R2_READ_BYTES.toLocaleString("en-US")}-byte limit). Inspect it directly in Cloudflare R2 Dashboard.`,
    );
  }

  const fullText = await object.text();
  const totalLength = fullText.length;

  const safeOffset = Number.isFinite(offset)
    ? Math.max(0, Math.floor(offset))
    : 0;
  const safeLimit = Number.isFinite(limit)
    ? Math.min(MAX_READ_LIMIT, Math.max(1, Math.floor(limit)))
    : DEFAULT_READ_LIMIT;

  const content = fullText.slice(safeOffset, safeOffset + safeLimit);
  const returnedLength = content.length;
  const endOffset = safeOffset + returnedLength;
  const hasMore = endOffset < totalLength;
  const nextOffset = hasMore ? endOffset : null;

  return {
    key,
    totalLength,
    offset: safeOffset,
    returnedLength,
    hasMore,
    nextOffset,
    content,
  };
}
