// Web Crypto API (AES-GCM) encryption/decryption for auth tokens & constant-time comparison

const AES_GCM_IV_LENGTH = 12;
const MIN_SECRET_REDACTION_LENGTH = 4;
const encoder = new TextEncoder();
const decoder = new TextDecoder();

function bytesToBase64(bytes: Uint8Array): string {
  let binary = "";
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...chunk);
  }
  return btoa(binary);
}

function base64ToBytes(base64: string): Uint8Array<ArrayBuffer> {
  let binary: string;
  try {
    binary = atob(base64);
  } catch {
    throw new Error("Invalid base64 encoding in encrypted payload.");
  }
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

async function deriveAesKey(encryptionKey: string): Promise<CryptoKey> {
  if (!encryptionKey || encryptionKey.trim().length === 0) {
    throw new Error("ENCRYPTION_KEY is missing or empty.");
  }
  const rawKeyBytes = encoder.encode(encryptionKey);
  const hashedKey = await crypto.subtle.digest("SHA-256", rawKeyBytes);
  return crypto.subtle.importKey(
    "raw",
    hashedKey,
    { name: "AES-GCM" },
    false,
    ["encrypt", "decrypt"],
  );
}

export async function encryptSecret(
  plaintext: string,
  encryptionKey: string,
): Promise<string> {
  const key = await deriveAesKey(encryptionKey);
  const iv = crypto.getRandomValues(new Uint8Array(AES_GCM_IV_LENGTH));
  const plaintextBytes = encoder.encode(plaintext);

  const ciphertextBuffer = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv },
    key,
    plaintextBytes,
  );

  const ivBase64 = bytesToBase64(iv);
  const ciphertextBase64 = bytesToBase64(new Uint8Array(ciphertextBuffer));
  return `${ivBase64}:${ciphertextBase64}`;
}

export async function decryptSecret(
  encryptedPayload: string,
  encryptionKey: string,
): Promise<string> {
  const parts = encryptedPayload.split(":");
  if (parts.length !== 2 || !parts[0] || !parts[1]) {
    throw new Error(
      "Invalid encrypted payload format. Expected '<base64_iv>:<base64_ciphertext>'.",
    );
  }

  const [ivBase64, ciphertextBase64] = parts;
  const iv = base64ToBytes(ivBase64);
  if (iv.length !== AES_GCM_IV_LENGTH) {
    throw new Error(
      `Invalid IV length in encrypted payload: expected ${AES_GCM_IV_LENGTH} bytes, got ${iv.length}.`,
    );
  }

  const ciphertext = base64ToBytes(ciphertextBase64);
  if (ciphertext.length === 0) {
    throw new Error("Encrypted payload contains empty ciphertext.");
  }

  const key = await deriveAesKey(encryptionKey);

  try {
    const plaintextBuffer = await crypto.subtle.decrypt(
      { name: "AES-GCM", iv },
      key,
      ciphertext,
    );
    return decoder.decode(plaintextBuffer);
  } catch {
    throw new Error(
      "Failed to decrypt secret. The encryption key may be incorrect or the payload is corrupted.",
    );
  }
}

export function constantTimeEqual(a: string, b: string): boolean {
  const bytesA = encoder.encode(a);
  const bytesB = encoder.encode(b);
  const maxLength = Math.max(bytesA.length, bytesB.length);

  let diff = bytesA.length ^ bytesB.length;
  for (let i = 0; i < maxLength; i++) {
    diff |= (bytesA[i] ?? 0) ^ (bytesB[i] ?? 0);
  }

  return diff === 0;
}

export function redactSensitiveText(
  input: string,
  secrets?: ReadonlyArray<string | undefined | null>,
): string {
  if (!input) {
    return "";
  }

  let output = input;

  if (secrets && secrets.length > 0) {
    const uniqueSecrets = Array.from(
      new Set(
        secrets
          .map((value) => (typeof value === "string" ? value.trim() : ""))
          .filter((value) => value.length >= MIN_SECRET_REDACTION_LENGTH),
      ),
    ).sort((a, b) => b.length - a.length);

    for (const secret of uniqueSecrets) {
      output = output.split(secret).join("[REDACTED]");
    }
  }

  output = output.replace(
    /\b(Bearer|Basic|Token)\s+[A-Za-z0-9._~+/=-]{4,}/gi,
    "$1 [REDACTED]",
  );
  output = output.replace(
    /(authorization["']?\s*[:=]\s*)(["']?)[^\r\n"',}]+\2/gi,
    "$1$2[REDACTED]$2",
  );

  return output;
}

function bytesToBase64Url(bytes: Uint8Array): string {
  return bytesToBase64(bytes)
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/g, "");
}

function base64UrlToBytes(base64Url: string): Uint8Array<ArrayBuffer> {
  const normalized = base64Url.replace(/-/g, "+").replace(/_/g, "/");
  const paddingLength = (4 - (normalized.length % 4)) % 4;
  return base64ToBytes(normalized + "=".repeat(paddingLength));
}

export interface AdminSessionPayload {
  sub: string;
  exp: number;
  nonce: string;
}

async function deriveHmacKey(secret: string): Promise<CryptoKey> {
  if (!secret || secret.trim().length === 0) {
    throw new Error("Session signing secret is missing or empty.");
  }
  return crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
}

export async function signSessionToken(
  payload: AdminSessionPayload,
  secret: string,
): Promise<string> {
  const key = await deriveHmacKey(secret);
  const encodedPayload = bytesToBase64Url(
    encoder.encode(JSON.stringify(payload)),
  );
  const signatureBuffer = await crypto.subtle.sign(
    "HMAC",
    key,
    encoder.encode(encodedPayload),
  );
  const encodedSig = bytesToBase64Url(new Uint8Array(signatureBuffer));
  return `${encodedPayload}.${encodedSig}`;
}

export async function verifySessionToken(
  token: string,
  secret: string,
): Promise<AdminSessionPayload | null> {
  if (!token || !secret || secret.trim().length === 0) {
    return null;
  }

  const parts = token.split(".");
  if (parts.length !== 2 || !parts[0] || !parts[1]) {
    return null;
  }

  const [encodedPayload, providedSig] = parts;

  try {
    const key = await deriveHmacKey(secret);
    const expectedSigBuffer = await crypto.subtle.sign(
      "HMAC",
      key,
      encoder.encode(encodedPayload),
    );
    const expectedSig = bytesToBase64Url(new Uint8Array(expectedSigBuffer));

    if (!constantTimeEqual(providedSig, expectedSig)) {
      return null;
    }

    const decodedBytes = base64UrlToBytes(encodedPayload);
    const parsed: unknown = JSON.parse(decoder.decode(decodedBytes));
    if (typeof parsed !== "object" || parsed === null) {
      return null;
    }

    const record = parsed as Record<string, unknown>;
    if (
      typeof record.sub !== "string" ||
      record.sub.length === 0 ||
      typeof record.exp !== "number" ||
      !Number.isFinite(record.exp) ||
      typeof record.nonce !== "string" ||
      record.nonce.length === 0
    ) {
      return null;
    }

    if (record.exp <= Date.now()) {
      return null;
    }

    return {
      sub: record.sub,
      exp: record.exp,
      nonce: record.nonce,
    };
  } catch {
    return null;
  }
}

const PBKDF2_ITERATIONS = 100_000;

export async function hashPasswordPbkdf2(password: string): Promise<string> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const baseKey = await crypto.subtle.importKey(
    "raw",
    encoder.encode(password),
    "PBKDF2",
    false,
    ["deriveBits"],
  );
  const derivedBits = await crypto.subtle.deriveBits(
    {
      name: "PBKDF2",
      salt,
      iterations: PBKDF2_ITERATIONS,
      hash: "SHA-256",
    },
    baseKey,
    256,
  );
  return `pbkdf2$${PBKDF2_ITERATIONS}$${bytesToBase64Url(salt)}$${bytesToBase64Url(new Uint8Array(derivedBits))}`;
}

export async function verifyPasswordPbkdf2(
  password: string,
  storedHash: string,
): Promise<boolean> {
  const parts = storedHash.split("$");
  if (parts.length !== 4 || parts[0] !== "pbkdf2") {
    return false;
  }
  const iterations = Number.parseInt(parts[1], 10);
  if (!Number.isFinite(iterations) || iterations < 10_000) {
    return false;
  }
  try {
    const salt = base64UrlToBytes(parts[2]);
    const expectedHash = parts[3];
    const baseKey = await crypto.subtle.importKey(
      "raw",
      encoder.encode(password),
      "PBKDF2",
      false,
      ["deriveBits"],
    );
    const derivedBits = await crypto.subtle.deriveBits(
      {
        name: "PBKDF2",
        salt,
        iterations,
        hash: "SHA-256",
      },
      baseKey,
      256,
    );
    const actualHash = bytesToBase64Url(new Uint8Array(derivedBits));
    return constantTimeEqual(actualHash, expectedHash);
  } catch {
    return false;
  }
}

const SHORT_ID_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

export function generateShortId(length: number = 5): string {
  const safeLength = Math.max(4, Math.min(16, Math.floor(length)));
  const randomBytes = crypto.getRandomValues(new Uint8Array(safeLength));
  let id = "";
  for (let i = 0; i < safeLength; i++) {
    id += SHORT_ID_ALPHABET[randomBytes[i] & 31];
  }
  return id;
}
