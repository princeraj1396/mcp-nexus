import { describe, expect, it, vi } from "vitest";
import {
  LARGE_OUTPUT_THRESHOLD,
  MAX_R2_READ_BYTES,
  offloadLargeOutputIfNeeded,
  readR2Output,
} from "../src/storage/r2";

describe("R2 storage offloading & safe reader", () => {
  it("returns inline text when output is at or below threshold", async () => {
    const put = vi.fn();
    const bucket = { put } as unknown as R2Bucket;
    const text = "x".repeat(LARGE_OUTPUT_THRESHOLD);

    const result = await offloadLargeOutputIfNeeded(
      bucket,
      "github",
      "list_repos",
      text,
    );

    expect(result).toEqual({ offloaded: false, text });
    expect(put).not.toHaveBeenCalled();
  });

  it("offloads oversized output with customMetadata and 2000-char preview", async () => {
    const put = vi.fn().mockResolvedValue(undefined);
    const bucket = { put } as unknown as R2Bucket;
    const rawText = "A".repeat(LARGE_OUTPUT_THRESHOLD + 500);

    const result = await offloadLargeOutputIfNeeded(
      bucket,
      "my github!",
      "search/code",
      rawText,
    );

    expect(result.offloaded).toBe(true);
    if (!result.offloaded) return;

    expect(result.key).toMatch(/^outputs\/\d+-my_github-search_code-[a-f0-9-]+\.txt$/);
    expect(result.summaryText).toContain(result.key);
    expect(put).toHaveBeenCalledWith(result.key, rawText, {
      httpMetadata: { contentType: "text/plain; charset=utf-8" },
      customMetadata: {
        alias: "my_github",
        toolName: "search_code",
        charLength: String(rawText.length),
      },
    });
  });

  it("reads paginated slices safely and rejects path traversal keys", async () => {
    const payload = "0123456789abcdefghij";
    const bucket = {
      get: vi.fn().mockResolvedValue({
        size: payload.length,
        text: async () => payload,
      }),
    } as unknown as R2Bucket;

    const first = await readR2Output(bucket, "outputs/sample.txt", 0, 10);
    expect(first).toEqual({
      key: "outputs/sample.txt",
      totalLength: 20,
      offset: 0,
      returnedLength: 10,
      hasMore: true,
      nextOffset: 10,
      content: "0123456789",
    });

    const second = await readR2Output(bucket, "outputs/sample.txt", 10, 10);
    expect(second.hasMore).toBe(false);
    expect(second.nextOffset).toBeNull();
    expect(second.content).toBe("abcdefghij");

    for (const badKey of [
      "../secret.txt",
      "outputs/../secret.txt",
      "outputs/%2e%2e/secret.txt",
      "other/file.txt",
    ]) {
      await expect(readR2Output(bucket, badKey)).rejects.toThrow(
        /Invalid R2 object key/i,
      );
    }
  });

  it("rejects R2 objects exceeding MAX_R2_READ_BYTES and cancels body stream", async () => {
    const cancel = vi.fn().mockResolvedValue(undefined);
    const text = vi.fn();
    const bucket = {
      get: vi.fn().mockResolvedValue({
        size: MAX_R2_READ_BYTES + 1,
        body: { cancel },
        text,
      }),
    } as unknown as R2Bucket;

    await expect(readR2Output(bucket, "outputs/huge.txt")).rejects.toThrow(
      /too large to read safely/i,
    );
    expect(cancel).toHaveBeenCalledTimes(1);
    expect(text).not.toHaveBeenCalled();
  });
});
