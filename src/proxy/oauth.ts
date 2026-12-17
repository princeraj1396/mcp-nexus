// OAuth 2.0 (Authorization Code PKCE & Client Credentials), token refresh & unified auth resolver

import { getMcpServerByAlias, updateOAuthTokens } from "../storage/d1";
import type {
  McpServerRecord,
  OAuth2Config,
  OAuth2TokenBundle,
} from "../types";
import {
  decryptSecret,
  encryptSecret,
  redactSensitiveText,
} from "../utils/crypto";
import { createSafeFetch, validateRemoteMcpUrl } from "./transport";

const OAUTH_TOKEN_TIMEOUT_MS = 12_000;
const OAUTH_STATE_TTL_MS = 10 * 60 * 1000; // 10 minutes
const TOKEN_EXPIRY_SKEW_MS = 60_000; // Refresh 60s before expiry

const encoder = new TextEncoder();

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = "";
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...chunk);
  }
  return btoa(binary)
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/g, "");
}

function generateRandomBase64Url(byteLength = 32): string {
  return bytesToBase64Url(crypto.getRandomValues(new Uint8Array(byteLength)));
}

export async function generatePkcePair(): Promise<{
  state: string;
  codeVerifier: string;
  codeChallenge: string;
}> {
  const state = generateRandomBase64Url(24);
  const codeVerifier = generateRandomBase64Url(32);
  const digest = await crypto.subtle.digest(
    "SHA-256",
    encoder.encode(codeVerifier),
  );
  const codeChallenge = bytesToBase64Url(new Uint8Array(digest));
  return { state, codeVerifier, codeChallenge };
}

export function validateOAuthConfig(config: OAuth2Config): OAuth2Config {
  if (
    config.grantType !== "authorization_code" &&
    config.grantType !== "client_credentials"
  ) {
    throw new Error(`Unsupported OAuth 2.0 grantType: "${String(config.grantType)}".`);
  }

  const clientId = config.clientId?.trim();
  if (!clientId) {
    throw new Error("OAuth 2.0 clientId is required.");
  }

  const rawTokenUrl = config.tokenUrl?.trim();
  if (!rawTokenUrl) {
    throw new Error("OAuth 2.0 tokenUrl is required.");
  }
  validateRemoteMcpUrl(rawTokenUrl);

  let normalizedAuthUrl: string | undefined;
  if (config.grantType === "authorization_code") {
    const rawAuthUrl = config.authorizationUrl?.trim();
    if (!rawAuthUrl) {
      throw new Error(
        "OAuth 2.0 authorizationUrl is required for authorization_code grant.",
      );
    }
    validateRemoteMcpUrl(rawAuthUrl);
    normalizedAuthUrl = rawAuthUrl;
  } else if (config.authorizationUrl?.trim()) {
    validateRemoteMcpUrl(config.authorizationUrl.trim());
    normalizedAuthUrl = config.authorizationUrl.trim();
  }

  const clientSecret = config.clientSecret?.trim();
  const scopes = config.scopes?.trim();

  return {
    grantType: config.grantType,
    authorizationUrl: normalizedAuthUrl,
    tokenUrl: rawTokenUrl,
    clientId,
    clientSecret: clientSecret && clientSecret.length > 0 ? clientSecret : undefined,
    scopes: scopes && scopes.length > 0 ? scopes : undefined,
  };
}

export function buildAuthorizationUrl(params: {
  config: OAuth2Config;
  redirectUri: string;
  state: string;
  codeChallenge: string;
}): { authorizeUrl: string; expiresAt: string } {
  const validated = validateOAuthConfig(params.config);
  if (validated.grantType !== "authorization_code" || !validated.authorizationUrl) {
    throw new Error(
      "OAuth 2.0 server is not configured for authorization_code flow.",
    );
  }

  let redirectParsed: URL;
  try {
    redirectParsed = new URL(params.redirectUri);
  } catch {
    throw new Error(`Invalid OAuth redirect URI: "${params.redirectUri}".`);
  }
  if (redirectParsed.protocol !== "http:" && redirectParsed.protocol !== "https:") {
    throw new Error("OAuth redirect URI must use http: or https:.");
  }

  const authUrl = validateRemoteMcpUrl(validated.authorizationUrl);
  authUrl.searchParams.set("response_type", "code");
  authUrl.searchParams.set("client_id", validated.clientId);
  authUrl.searchParams.set("redirect_uri", redirectParsed.toString());
  authUrl.searchParams.set("state", params.state);
  authUrl.searchParams.set("code_challenge", params.codeChallenge);
  authUrl.searchParams.set("code_challenge_method", "S256");

  if (validated.scopes) {
    authUrl.searchParams.set("scope", validated.scopes);
  }

  return {
    authorizeUrl: authUrl.toString(),
    expiresAt: new Date(Date.now() + OAUTH_STATE_TTL_MS).toISOString(),
  };
}

function normalizeTokenBundle(
  payload: Record<string, unknown>,
  fallbackRefreshToken?: string,
): OAuth2TokenBundle {
  const accessToken =
    typeof payload.access_token === "string" ? payload.access_token.trim() : "";
  if (!accessToken) {
    throw new Error(
      "OAuth 2.0 token endpoint response did not include a valid access_token.",
    );
  }

  const rawTokenType =
    typeof payload.token_type === "string" && payload.token_type.trim()
      ? payload.token_type.trim()
      : "Bearer";
  const tokenType =
    rawTokenType.toLowerCase() === "bearer" ? "Bearer" : rawTokenType;

  const refreshToken =
    typeof payload.refresh_token === "string" && payload.refresh_token.trim()
      ? payload.refresh_token.trim()
      : fallbackRefreshToken;

  let expiresAt: string | null = null;
  if (
    typeof payload.expires_in === "number" &&
    Number.isFinite(payload.expires_in) &&
    payload.expires_in > 0
  ) {
    expiresAt = new Date(Date.now() + payload.expires_in * 1000).toISOString();
  } else if (
    typeof payload.expires_in === "string" &&
    /^\d+$/.test(payload.expires_in.trim())
  ) {
    const seconds = Number.parseInt(payload.expires_in.trim(), 10);
    if (seconds > 0) {
      expiresAt = new Date(Date.now() + seconds * 1000).toISOString();
    }
  }

  const scope =
    typeof payload.scope === "string" && payload.scope.trim()
      ? payload.scope.trim()
      : undefined;

  return {
    accessToken,
    refreshToken,
    tokenType,
    expiresAt,
    scope,
  };
}

async function postTokenRequest(
  config: OAuth2Config,
  formParams: URLSearchParams,
  fallbackRefreshToken?: string,
): Promise<OAuth2TokenBundle> {
  const validated = validateOAuthConfig(config);
  const parsedTokenUrl = validateRemoteMcpUrl(validated.tokenUrl);
  const safeFetch = createSafeFetch(parsedTokenUrl.origin);

  const controller = new AbortController();
  const timeoutId = setTimeout(() => {
    controller.abort();
  }, OAUTH_TOKEN_TIMEOUT_MS);

  try {
    let response: Response;
    try {
      response = await safeFetch(parsedTokenUrl.toString(), {
        method: "POST",
        headers: {
          "Content-Type": "application/x-www-form-urlencoded",
          Accept: "application/json",
        },
        body: formParams.toString(),
        signal: controller.signal,
      });
    } catch (error) {
      if (controller.signal.aborted) {
        throw new Error(
          `OAuth 2.0 token request timed out after ${OAUTH_TOKEN_TIMEOUT_MS / 1000}s.`,
        );
      }
      const msg = error instanceof Error ? error.message : String(error);
      throw new Error(
        `OAuth 2.0 token request failed: ${redactSensitiveText(msg, [validated.clientSecret])}`,
      );
    }

    const bodyText = await response.text();
    let parsedJson: unknown = null;
    try {
      parsedJson = bodyText ? JSON.parse(bodyText) : null;
    } catch {
      parsedJson = null;
    }

    if (!response.ok) {
      const oauthError =
        parsedJson &&
        typeof parsedJson === "object" &&
        typeof (parsedJson as Record<string, unknown>).error === "string"
          ? String((parsedJson as Record<string, unknown>).error)
          : undefined;
      const oauthDesc =
        parsedJson &&
        typeof parsedJson === "object" &&
        typeof (parsedJson as Record<string, unknown>).error_description === "string"
          ? String((parsedJson as Record<string, unknown>).error_description)
          : undefined;

      const detail = oauthDesc
        ? `${oauthError ?? "error"}: ${oauthDesc}`
        : (oauthError ?? bodyText.slice(0, 300));
      const safeDetail = redactSensitiveText(detail, [validated.clientSecret]);
      throw new Error(
        `OAuth 2.0 token endpoint returned HTTP ${response.status}${safeDetail ? ` (${safeDetail})` : ""}.`,
      );
    }

    if (typeof parsedJson !== "object" || parsedJson === null) {
      throw new Error(
        "OAuth 2.0 token endpoint returned non-JSON response.",
      );
    }

    return normalizeTokenBundle(
      parsedJson as Record<string, unknown>,
      fallbackRefreshToken,
    );
  } finally {
    clearTimeout(timeoutId);
  }
}

export async function exchangeAuthorizationCode(params: {
  config: OAuth2Config;
  code: string;
  redirectUri: string;
  codeVerifier: string;
}): Promise<OAuth2TokenBundle> {
  const validated = validateOAuthConfig(params.config);
  const form = new URLSearchParams();
  form.set("grant_type", "authorization_code");
  form.set("code", params.code);
  form.set("redirect_uri", params.redirectUri);
  form.set("client_id", validated.clientId);
  form.set("code_verifier", params.codeVerifier);

  if (validated.clientSecret) {
    form.set("client_secret", validated.clientSecret);
  }

  return postTokenRequest(validated, form);
}

export async function fetchClientCredentialsToken(
  config: OAuth2Config,
): Promise<OAuth2TokenBundle> {
  const validated = validateOAuthConfig(config);
  const form = new URLSearchParams();
  form.set("grant_type", "client_credentials");
  form.set("client_id", validated.clientId);

  if (validated.clientSecret) {
    form.set("client_secret", validated.clientSecret);
  }
  if (validated.scopes) {
    form.set("scope", validated.scopes);
  }

  return postTokenRequest(validated, form);
}

export async function refreshAccessToken(
  config: OAuth2Config,
  refreshToken: string,
): Promise<OAuth2TokenBundle> {
  const validated = validateOAuthConfig(config);
  const form = new URLSearchParams();
  form.set("grant_type", "refresh_token");
  form.set("refresh_token", refreshToken);
  form.set("client_id", validated.clientId);

  if (validated.clientSecret) {
    form.set("client_secret", validated.clientSecret);
  }
  if (validated.scopes) {
    form.set("scope", validated.scopes);
  }

  return postTokenRequest(validated, form, refreshToken);
}

function isTokenExpiredOrExpiring(expiresAt?: string | null): boolean {
  if (!expiresAt) {
    return false;
  }
  const expiresMs = Date.parse(expiresAt);
  if (!Number.isFinite(expiresMs)) {
    return false;
  }
  return expiresMs - TOKEN_EXPIRY_SKEW_MS <= Date.now();
}

function formatAuthorizationHeader(bundle: OAuth2TokenBundle): string {
  const scheme =
    bundle.tokenType && bundle.tokenType.trim().length > 0
      ? bundle.tokenType.trim()
      : "Bearer";
  const normalizedScheme =
    scheme.toLowerCase() === "bearer" ? "Bearer" : scheme;
  return `${normalizedScheme} ${bundle.accessToken}`;
}

export interface ResolvedServerAuth {
  authHeader?: string;
  secretsToRedact: string[];
}

const inFlightOAuthRefreshes = new Map<string, Promise<ResolvedServerAuth>>();

async function tryReadRotatedBundleFromD1(params: {
  db: D1Database;
  alias: string;
  previousEncryptedTokens?: string | null;
  encryptionKey: string;
  baseSecrets: string[];
}): Promise<ResolvedServerAuth | null> {
  try {
    const latestRecord = await getMcpServerByAlias(params.db, params.alias);
    if (
      !latestRecord?.encrypted_oauth_tokens ||
      latestRecord.encrypted_oauth_tokens === params.previousEncryptedTokens
    ) {
      return null;
    }

    const latestJson = await decryptSecret(
      latestRecord.encrypted_oauth_tokens,
      params.encryptionKey,
    );
    const latestBundle = JSON.parse(latestJson) as OAuth2TokenBundle;
    if (
      !latestBundle?.accessToken ||
      isTokenExpiredOrExpiring(
        latestBundle.expiresAt ?? latestRecord.oauth_expires_at ?? null,
      )
    ) {
      return null;
    }

    const header = formatAuthorizationHeader(latestBundle);
    const secrets = [...params.baseSecrets, latestBundle.accessToken, header];
    if (latestBundle.refreshToken) {
      secrets.push(latestBundle.refreshToken);
    }
    return {
      authHeader: header,
      secretsToRedact: secrets,
    };
  } catch {
    return null;
  }
}

export async function resolveServerAuthHeader(params: {
  db: D1Database;
  record: McpServerRecord;
  encryptionKey?: string;
  forceRefresh?: boolean;
}): Promise<ResolvedServerAuth> {
  const { db, record, encryptionKey, forceRefresh = false } = params;
  const effectiveAuthType =
    record.auth_type ?? (record.encrypted_auth ? "bearer" : "none");

  if (effectiveAuthType === "none") {
    return { authHeader: undefined, secretsToRedact: [] };
  }

  if (effectiveAuthType === "bearer") {
    if (!record.encrypted_auth) {
      return { authHeader: undefined, secretsToRedact: [] };
    }
    if (!encryptionKey || encryptionKey.trim().length === 0) {
      throw new Error(
        "Server misconfigured: ENCRYPTION_KEY is not set in Worker environment.",
      );
    }
    const decrypted = await decryptSecret(record.encrypted_auth, encryptionKey);
    return {
      authHeader: decrypted,
      secretsToRedact: [decrypted],
    };
  }

  // oauth2
  if (!encryptionKey || encryptionKey.trim().length === 0) {
    throw new Error(
      "Server misconfigured: ENCRYPTION_KEY is not set in Worker environment.",
    );
  }
  if (!record.encrypted_oauth_config) {
    throw new Error(
      `OAuth 2.0 configuration is missing for '${record.alias}'. Configure it in the Control Panel (/admin).`,
    );
  }

  const configJson = await decryptSecret(
    record.encrypted_oauth_config,
    encryptionKey,
  );
  let parsedRawConfig: unknown;
  try {
    parsedRawConfig = JSON.parse(configJson);
  } catch {
    throw new Error(
      `Corrupted OAuth 2.0 configuration for '${record.alias}'. Re-save OAuth settings in the Control Panel (/admin).`,
    );
  }
  const parsedConfig = validateOAuthConfig(parsedRawConfig as OAuth2Config);
  const secretsToRedact: string[] = [];
  if (parsedConfig.clientSecret) {
    secretsToRedact.push(parsedConfig.clientSecret);
  }

  let currentBundle: OAuth2TokenBundle | null = null;
  if (record.encrypted_oauth_tokens) {
    const tokensJson = await decryptSecret(
      record.encrypted_oauth_tokens,
      encryptionKey,
    );
    try {
      currentBundle = JSON.parse(tokensJson) as OAuth2TokenBundle;
    } catch {
      currentBundle = null;
    }
    if (currentBundle?.accessToken) {
      secretsToRedact.push(currentBundle.accessToken);
    }
    if (currentBundle?.refreshToken) {
      secretsToRedact.push(currentBundle.refreshToken);
    }
  }

  if (
    !forceRefresh &&
    currentBundle &&
    currentBundle.accessToken &&
    !isTokenExpiredOrExpiring(
      currentBundle.expiresAt ?? record.oauth_expires_at ?? null,
    )
  ) {
    const header = formatAuthorizationHeader(currentBundle);
    secretsToRedact.push(header);
    return { authHeader: header, secretsToRedact };
  }

  const flightKey = `${record.alias}:${parsedConfig.tokenUrl}:${record.encrypted_oauth_tokens ?? ""}:${forceRefresh ? "force" : "auto"}`;
  const existingFlight = inFlightOAuthRefreshes.get(flightKey);
  if (existingFlight) {
    const coalesced = await existingFlight;
    return {
      authHeader: coalesced.authHeader,
      secretsToRedact: [...coalesced.secretsToRedact],
    };
  }

  const refreshPromise = (async (): Promise<ResolvedServerAuth> => {
    let refreshedBundle: OAuth2TokenBundle | null = null;
    if (currentBundle?.refreshToken) {
      try {
        refreshedBundle = await refreshAccessToken(
          parsedConfig,
          currentBundle.refreshToken,
        );
      } catch (error) {
        const rotatedFromD1 = await tryReadRotatedBundleFromD1({
          db,
          alias: record.alias,
          previousEncryptedTokens: record.encrypted_oauth_tokens,
          encryptionKey,
          baseSecrets: secretsToRedact,
        });
        if (rotatedFromD1) {
          return rotatedFromD1;
        }

        const msg = error instanceof Error ? error.message : String(error);
        throw new Error(
          `OAuth 2.0 token refresh failed for '${record.alias}'. Re-authorize in the Control Panel (/admin). Details: ${redactSensitiveText(msg, secretsToRedact)}`,
        );
      }
    } else if (parsedConfig.grantType === "client_credentials") {
      refreshedBundle = await fetchClientCredentialsToken(parsedConfig);
    }

    if (!refreshedBundle) {
      throw new Error(
        `OAuth 2.0 authorization required or expired for '${record.alias}'. Re-authorize in the Control Panel (/admin).`,
      );
    }

    const encryptedTokens = await encryptSecret(
      JSON.stringify(refreshedBundle),
      encryptionKey,
    );
    await updateOAuthTokens(
      db,
      record.alias,
      encryptedTokens,
      refreshedBundle.expiresAt ?? null,
    );

    const header = formatAuthorizationHeader(refreshedBundle);
    const allSecrets = [...secretsToRedact, refreshedBundle.accessToken, header];
    if (refreshedBundle.refreshToken) {
      allSecrets.push(refreshedBundle.refreshToken);
    }

    return {
      authHeader: header,
      secretsToRedact: allSecrets,
    };
  })();

  inFlightOAuthRefreshes.set(flightKey, refreshPromise);
  try {
    const resolved = await refreshPromise;
    return {
      authHeader: resolved.authHeader,
      secretsToRedact: [...resolved.secretsToRedact],
    };
  } finally {
    if (inFlightOAuthRefreshes.get(flightKey) === refreshPromise) {
      inFlightOAuthRefreshes.delete(flightKey);
    }
  }
}

