// Admin authentication, HMAC-SHA256 signed cookies, brute-force limiter & CSRF Origin check

import type { Context, MiddlewareHandler } from "hono";
import { z } from "zod";
import { getAdminConfig, saveAdminConfigIfEmpty } from "../storage/d1";
import type { Env } from "../types";
import {
  type AdminSessionPayload,
  constantTimeEqual,
  hashPasswordPbkdf2,
  signSessionToken,
  verifyPasswordPbkdf2,
  verifySessionToken,
} from "../utils/crypto";

export const ADMIN_SESSION_COOKIE = "mcp_nexus_admin";
const SESSION_TTL_MS = 12 * 60 * 60 * 1000; // 12 hours
const RATE_LIMIT_WINDOW_MS = 5 * 60 * 1000; // 5 minutes
const RATE_LIMIT_MAX_FAILURES = 10;

const loginSchema = z.object({
  username: z.string().trim().min(1).max(64).optional(),
  password: z.string().min(1).max(256),
});

const setupSchema = z.object({
  username: z.string().trim().min(1).max(64).optional().default("admin"),
  password: z.string().min(8).max(256),
});

interface ClaimedAdminCredential {
  username: string;
  passwordHash: string;
}

const claimedCredentials = new Map<string, ClaimedAdminCredential>();
const failedLoginBuckets = new Map<string, number[]>();

function getBootstrapBucketKey(env: Env): string {
  return env.SECRET_SLUG?.trim() || "default";
}

function getClientIp(c: Context<{ Bindings: Env }>): string {
  const cfIp = c.req.header("cf-connecting-ip")?.trim();
  if (cfIp) return cfIp;

  const forwarded = c.req.header("x-forwarded-for")?.split(",")[0]?.trim();
  if (forwarded) return forwarded;

  return "local";
}

function checkRateLimit(clientKey: string): {
  allowed: boolean;
  retryAfterSeconds: number;
} {
  const now = Date.now();
  const windowStart = now - RATE_LIMIT_WINDOW_MS;
  const attempts = (failedLoginBuckets.get(clientKey) ?? []).filter(
    (ts) => ts > windowStart,
  );
  if (attempts.length === 0) {
    failedLoginBuckets.delete(clientKey);
    return { allowed: true, retryAfterSeconds: 0 };
  }
  failedLoginBuckets.set(clientKey, attempts);

  if (attempts.length >= RATE_LIMIT_MAX_FAILURES) {
    const oldest = attempts[0];
    const retryAfterSeconds = Math.max(
      1,
      Math.ceil((oldest + RATE_LIMIT_WINDOW_MS - now) / 1000),
    );
    return { allowed: false, retryAfterSeconds };
  }

  return { allowed: true, retryAfterSeconds: 0 };
}

function recordFailedAttempt(clientKey: string): void {
  const now = Date.now();
  const windowStart = now - RATE_LIMIT_WINDOW_MS;
  const attempts = (failedLoginBuckets.get(clientKey) ?? []).filter(
    (ts) => ts > windowStart,
  );
  attempts.push(now);
  failedLoginBuckets.set(clientKey, attempts);
}

function clearFailedAttempts(clientKey: string): void {
  failedLoginBuckets.delete(clientKey);
}

function parseCookieHeader(
  cookieHeader: string | undefined,
  name: string,
): string | null {
  if (!cookieHeader) {
    return null;
  }

  const pairs = cookieHeader.split(";");
  for (const pair of pairs) {
    const eqIndex = pair.indexOf("=");
    if (eqIndex <= 0) continue;
    const key = pair.slice(0, eqIndex).trim();
    if (key === name) {
      return decodeURIComponent(pair.slice(eqIndex + 1).trim());
    }
  }
  return null;
}

function isHttpsRequest(c: Context<{ Bindings: Env }>): boolean {
  const forwardedProto = c.req.header("x-forwarded-proto")?.toLowerCase();
  if (forwardedProto) {
    return forwardedProto.split(",")[0]?.trim() === "https";
  }
  try {
    return new URL(c.req.url).protocol === "https:";
  } catch {
    return false;
  }
}

function buildSessionCookieHeader(
  c: Context<{ Bindings: Env }>,
  value: string,
  maxAgeSeconds: number,
): string {
  const secure = isHttpsRequest(c);
  const parts = [
    `${ADMIN_SESSION_COOKIE}=${encodeURIComponent(value)}`,
    "Path=/",
    "HttpOnly",
    `Max-Age=${maxAgeSeconds}`,
  ];

  if (secure) {
    parts.push("Secure", "SameSite=None", "Partitioned");
  } else {
    parts.push("SameSite=Lax");
  }

  return parts.join("; ");
}

function getSigningSecret(env: Env): string | null {
  const key = env.ENCRYPTION_KEY?.trim();
  if (!key) {
    return null;
  }
  return key;
}

export function isSameOriginMutation(c: Context<{ Bindings: Env }>): boolean {
  const method = c.req.method.toUpperCase();
  if (method === "GET" || method === "HEAD" || method === "OPTIONS") {
    return true;
  }

  const originOrReferer =
    c.req.header("origin")?.trim() || c.req.header("referer")?.trim();
  if (!originOrReferer) {
    return true;
  }

  const expectedHost = (
    c.req.header("x-forwarded-host") ??
    c.req.header("host") ??
    ""
  )
    .split(",")[0]
    ?.trim()
    .toLowerCase();

  if (!expectedHost) {
    return false;
  }

  try {
    const sourceHost = new URL(originOrReferer).host.toLowerCase();
    return sourceHost === expectedHost;
  } catch {
    return false;
  }
}

async function getConfiguredAdminCredentials(env: Env): Promise<{
  mode: "env" | "claimed" | "setup_required" | "unconfigured";
  username?: string;
  password?: string;
  claimed?: ClaimedAdminCredential;
}> {
  const envPassword = env.ADMIN_PASSWORD?.trim();
  if (envPassword && envPassword.length > 0) {
    return {
      mode: "env",
      username: env.ADMIN_USERNAME?.trim() || "admin",
      password: envPassword,
    };
  }

  if (env.DB) {
    const dbAdmin = await getAdminConfig(env.DB);
    if (dbAdmin) {
      return {
        mode: "claimed",
        claimed: {
          username: dbAdmin.username,
          passwordHash: dbAdmin.password_hash,
        },
      };
    }
  }

  const claimed = claimedCredentials.get(getBootstrapBucketKey(env));
  if (claimed) {
    return {
      mode: "claimed",
      claimed,
    };
  }

  if (env.ALLOW_ADMIN_SETUP === "true") {
    return { mode: "setup_required" };
  }

  return { mode: "unconfigured" };
}

export async function getAuthenticatedSession(
  c: Context<{ Bindings: Env }>,
): Promise<AdminSessionPayload | null> {
  const signingSecret = getSigningSecret(c.env);
  if (!signingSecret) {
    return null;
  }

  const cookieToken = parseCookieHeader(
    c.req.header("cookie"),
    ADMIN_SESSION_COOKIE,
  );
  if (cookieToken) {
    const verified = await verifySessionToken(cookieToken, signingSecret);
    if (verified) {
      return verified;
    }
  }

  const authHeader = c.req.header("authorization")?.trim();
  if (authHeader && authHeader.toLowerCase().startsWith("bearer ")) {
    const bearerToken = authHeader.slice(7).trim();
    if (bearerToken) {
      return verifySessionToken(bearerToken, signingSecret);
    }
  }

  return null;
}

async function issueSessionCookie(
  c: Context<{ Bindings: Env }>,
  username: string,
  signingSecret: string,
): Promise<void> {
  const nonceBytes = crypto.getRandomValues(new Uint8Array(12));
  const nonce = Array.from(nonceBytes, (b) => b.toString(16).padStart(2, "0")).join("");
  const token = await signSessionToken(
    {
      sub: username,
      exp: Date.now() + SESSION_TTL_MS,
      nonce,
    },
    signingSecret,
  );
  c.header(
    "Set-Cookie",
    buildSessionCookieHeader(c, token, Math.floor(SESSION_TTL_MS / 1000)),
  );
}

function areBindingsPending(env: Env): boolean {
  return (
    !env?.DB &&
    !env?.ENCRYPTION_KEY?.trim() &&
    !env?.ADMIN_PASSWORD?.trim()
  );
}

export async function isAdminSetupPending(env: Env): Promise<boolean> {
  const creds = await getConfiguredAdminCredentials(env);
  if (creds.mode === "setup_required") {
    return true;
  }
  return creds.mode === "unconfigured" && areBindingsPending(env);
}

export async function handleAdminSession(
  c: Context<{ Bindings: Env }>,
): Promise<Response> {
  const creds = await getConfiguredAdminCredentials(c.env);
  const session = await getAuthenticatedSession(c);
  const bindingsPending =
    creds.mode === "unconfigured" && areBindingsPending(c.env);

  return c.json({
    authenticated: session !== null,
    username: session?.sub ?? null,
    setupRequired: creds.mode === "setup_required",
    configured: creds.mode !== "unconfigured",
    ...(bindingsPending ? { bindingsPending: true } : {}),
  });
}

export async function handleAdminSetup(
  c: Context<{ Bindings: Env }>,
): Promise<Response> {
  if (!isSameOriginMutation(c)) {
    return c.json({ error: "Forbidden cross-origin request" }, 403);
  }

  const creds = await getConfiguredAdminCredentials(c.env);
  if (creds.mode === "env" || creds.mode === "claimed") {
    return c.json({ error: "Admin account is already configured." }, 409);
  }
  if (creds.mode === "unconfigured") {
    return c.json({ error: "Admin setup is disabled. Configure ADMIN_PASSWORD." }, 403);
  }

  const signingSecret = getSigningSecret(c.env);
  if (!signingSecret) {
    return c.json({ error: "Server misconfigured: ENCRYPTION_KEY is missing." }, 500);
  }

  let body: unknown;
  try {
    body = await c.req.json();
  } catch {
    return c.json({ error: "Invalid JSON request body." }, 400);
  }

  const parsed = setupSchema.safeParse(body);
  if (!parsed.success) {
    return c.json(
      {
        error: "Validation failed. Password must be at least 8 characters.",
        details: parsed.error.issues.map((i) => i.message),
      },
      400,
    );
  }

  const passwordHash = await hashPasswordPbkdf2(parsed.data.password);
  const username = parsed.data.username || "admin";

  if (c.env.DB) {
    const persistStatus = await saveAdminConfigIfEmpty(
      c.env.DB,
      username,
      passwordHash,
    );
    if (persistStatus === "exists") {
      return c.json({ error: "Admin account is already configured." }, 409);
    }
  }

  claimedCredentials.set(getBootstrapBucketKey(c.env), {
    username,
    passwordHash,
  });

  await issueSessionCookie(c, username, signingSecret);
  return c.json({
    authenticated: true,
    username,
    setupRequired: false,
  });
}

export async function handleAdminLogin(
  c: Context<{ Bindings: Env }>,
): Promise<Response> {
  if (!isSameOriginMutation(c)) {
    return c.json({ error: "Forbidden cross-origin request" }, 403);
  }

  const clientIp = getClientIp(c);
  const rate = checkRateLimit(clientIp);
  if (!rate.allowed) {
    c.header("Retry-After", String(rate.retryAfterSeconds));
    return c.json(
      { error: "Too many login attempts. Please retry later." },
      429,
    );
  }

  const creds = await getConfiguredAdminCredentials(c.env);
  if (creds.mode === "unconfigured") {
    return c.json(
      { error: "Admin authentication is not configured." },
      500,
    );
  }
  if (creds.mode === "setup_required") {
    return c.json(
      { error: "Initial admin setup required before login.", setupRequired: true },
      409,
    );
  }

  const signingSecret = getSigningSecret(c.env);
  if (!signingSecret) {
    return c.json(
      { error: "Server misconfigured: ENCRYPTION_KEY is missing." },
      500,
    );
  }

  let body: unknown;
  try {
    body = await c.req.json();
  } catch {
    return c.json({ error: "Invalid JSON request body." }, 400);
  }

  const parsed = loginSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: "Invalid credentials" }, 400);
  }

  const providedUsername = parsed.data.username ?? "admin";
  const providedPassword = parsed.data.password;

  let valid = false;
  let resolvedUsername = "admin";

  if (creds.mode === "env" && creds.username && creds.password) {
    const userMatch = constantTimeEqual(providedUsername, creds.username);
    const passMatch = constantTimeEqual(providedPassword, creds.password);
    valid = userMatch && passMatch;
    resolvedUsername = creds.username;
  } else if (creds.mode === "claimed" && creds.claimed) {
    const userMatch = constantTimeEqual(providedUsername, creds.claimed.username);
    const passMatch = await verifyPasswordPbkdf2(
      providedPassword,
      creds.claimed.passwordHash,
    );
    valid = userMatch && passMatch;
    resolvedUsername = creds.claimed.username;
  }

  if (!valid) {
    recordFailedAttempt(clientIp);
    return c.json({ error: "Invalid credentials" }, 401);
  }

  clearFailedAttempts(clientIp);
  await issueSessionCookie(c, resolvedUsername, signingSecret);

  return c.json({
    authenticated: true,
    username: resolvedUsername,
    setupRequired: false,
  });
}

export function handleAdminLogout(c: Context<{ Bindings: Env }>): Response {
  if (!isSameOriginMutation(c)) {
    return c.json({ error: "Forbidden cross-origin request" }, 403);
  }

  c.header("Set-Cookie", buildSessionCookieHeader(c, "", 0));
  return c.json({ authenticated: false });
}

export const requireAdminSession: MiddlewareHandler<{ Bindings: Env }> = async (
  c,
  next,
) => {
  if (!isSameOriginMutation(c)) {
    return c.json({ error: "Forbidden cross-origin request" }, 403);
  }

  const session = await getAuthenticatedSession(c);
  if (!session) {
    c.header("Set-Cookie", buildSessionCookieHeader(c, "", 0));
    return c.json({ error: "Unauthorized" }, 401);
  }

  await next();
};
