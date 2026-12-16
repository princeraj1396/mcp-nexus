import { describe, expect, it } from "vitest";
import {
  constantTimeEqual,
  decryptSecret,
  encryptSecret,
  redactSensitiveText,
} from "../src/utils/crypto";

describe("crypto utilities", () => {
  const key = "super-secret-master-encryption-key-32bytes";

  it("encrypts and decrypts plaintext round-trip including Unicode and large strings", async () => {
    const samples = [
      "Bearer sk-live-1234567890",
      "Token বাংলা-unicode-🔑-payload",
      "A".repeat(100_000),
    ];

    for (const sample of samples) {
      const encrypted = await encryptSecret(sample, key);
      expect(encrypted).toContain(":");
      expect(encrypted).not.toContain(sample.slice(0, 16));

      const decrypted = await decryptSecret(encrypted, key);
      expect(decrypted).toBe(sample);
    }
  });

  it("uses a fresh random 12-byte IV on every encryption", async () => {
    const first = await encryptSecret("Bearer same-token", key);
    const second = await encryptSecret("Bearer same-token", key);
    expect(first).not.toBe(second);
    expect(first.split(":")[0]).not.toBe(second.split(":")[0]);
  });

  it("rejects wrong key, tampered ciphertext, malformed payload, bad IV length, and empty key", async () => {
    const encrypted = await encryptSecret("Bearer secret-val", key);

    await expect(decryptSecret(encrypted, "wrong-key")).rejects.toThrow(
      /Failed to decrypt secret/i,
    );

    const [ivPart, ctPart] = encrypted.split(":");
    const tampered = `${ivPart}:${ctPart.slice(0, -2)}AA`;
    await expect(decryptSecret(tampered, key)).rejects.toThrow(
      /Failed to decrypt secret/i,
    );

    await expect(decryptSecret("no-colon-here", key)).rejects.toThrow(
      /Invalid encrypted payload format/i,
    );
    await expect(
      decryptSecret(`${btoa("short")}:${ctPart}`, key),
    ).rejects.toThrow(/Invalid IV length/i);
    await expect(encryptSecret("test", "   ")).rejects.toThrow(
      /ENCRYPTION_KEY is missing or empty/i,
    );
  });

  it("compares strings in constant time without length short-circuiting", () => {
    expect(constantTimeEqual("secret-slug-123", "secret-slug-123")).toBe(true);
    expect(constantTimeEqual("secret-slug-123", "secret-slug-124")).toBe(false);
    expect(constantTimeEqual("short", "much-longer-string")).toBe(false);
    expect(constantTimeEqual("", "")).toBe(true);
    expect(constantTimeEqual("", "a")).toBe(false);
  });

  it("redacts literal secrets, auth schemes, and Authorization headers/JSON fields", () => {
    const raw =
      'Failed at /my-secret-slug/mcp with Bearer sk_live_abc12345 and {"Authorization": "Basic dXNlcjpwYXNz"} key=master-key-xyz';
    const redacted = redactSensitiveText(raw, [
      "my-secret-slug",
      "master-key-xyz",
      "abc", // < 4 chars ignored
    ]);

    expect(redacted).not.toContain("my-secret-slug");
    expect(redacted).not.toContain("master-key-xyz");
    expect(redacted).not.toContain("sk_live_abc12345");
    expect(redacted).not.toContain("dXNlcjpwYXNz");
    expect(redacted).toContain("[REDACTED]");
  });
});
