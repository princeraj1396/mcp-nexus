import { afterEach, describe, expect, it, vi } from "vitest";
import {
  buildAuthorizationUrl,
  exchangeAuthorizationCode,
  fetchClientCredentialsToken,
  generatePkcePair,
  refreshAccessToken,
  resolveServerAuthHeader,
  validateOAuthConfig,
} from "../src/proxy/oauth";
import type { McpServerRecord, OAuth2Config, OAuth2TokenBundle } from "../src/types";
import { decryptSecret, encryptSecret } from "../src/utils/crypto";

const ENCRYPTION_KEY = "unit-test-master-encryption-key-32bytes";

function createTokenMockDb(
  onUpdateTokens?: (tokens: string | null, expiresAt: string | null, alias: string) => void,
): D1Database {
  return {
    prepare(sql: string) {
      let bound: unknown[] = [];
      const stmt = {
        bind(...args: unknown[]) {
          bound = args;
          return stmt;
        },
        async run() {
          if (sql.includes("UPDATE mcp_servers") && sql.includes("SET encrypted_oauth_tokens = ?")) {
            const [tokens, expiresAt, alias] = bound as [string | null, string | null, string];
            onUpdateTokens?.(tokens, expiresAt, alias);
          }
          return { success: true, meta: { changes: 1 } };
        },
        async first() {
          return null;
        },
        async all() {
          return { results: [], success: true, meta: { changes: 0 } };
        },
      };
      return stmt;
    },
  } as unknown as D1Database;
}

describe("OAuth 2.0 & Multi-Auth Proxy Engine (src/proxy/oauth.ts)", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("generates compliant S256 PKCE verifier and challenge pairs", async () => {
    const pair = await generatePkcePair();
    expect(pair.state.length).toBeGreaterThanOrEqual(24);
    expect(pair.codeVerifier.length).toBeGreaterThanOrEqual(40);
    expect(pair.codeChallenge).toMatch(/^[A-Za-z0-9_-]+$/);

    const expectedDigest = await crypto.subtle.digest(
      "SHA-256",
      new TextEncoder().encode(pair.codeVerifier),
    );
    const expectedChallenge = btoa(
      String.fromCharCode(...new Uint8Array(expectedDigest)),
    )
      .replace(/\+/g, "-")
      .replace(/\//g, "_")
      .replace(/=+$/g, "");

    expect(pair.codeChallenge).toBe(expectedChallenge);
  });

  it("enforces SSRF protection on authorizationUrl and tokenUrl", () => {
    expect(() =>
      validateOAuthConfig({
        grantType: "authorization_code",
        authorizationUrl: "https://localhost:8080/authorize",
        tokenUrl: "https://auth.example.com/token",
        clientId: "cid",
      }),
    ).toThrow(/Blocked remote MCP URL target/i);

    expect(() =>
      validateOAuthConfig({
        grantType: "client_credentials",
        tokenUrl: "http://169.254.169.254/latest/meta-data",
        clientId: "cid",
      }),
    ).toThrow(/Blocked remote MCP URL target/i);

    const valid = validateOAuthConfig({
      grantType: "authorization_code",
      authorizationUrl: "https://auth.example.com/authorize",
      tokenUrl: "https://auth.example.com/token",
      clientId: "  my-client  ",
      clientSecret: "  super-secret  ",
      scopes: "  read write  ",
    });
    expect(valid.clientId).toBe("my-client");
    expect(valid.clientSecret).toBe("super-secret");
    expect(valid.scopes).toBe("read write");
  });

  it("builds PKCE S256 authorization URL with state and optional scopes", () => {
    const { authorizeUrl, expiresAt } = buildAuthorizationUrl({
      config: {
        grantType: "authorization_code",
        authorizationUrl: "https://auth.example.com/oauth/authorize",
        tokenUrl: "https://auth.example.com/oauth/token",
        clientId: "client-abc",
        scopes: "read:tools write:items",
      },
      redirectUri: "https://gateway.example.com/api/oauth/callback",
      state: "state-123",
      codeChallenge: "challenge-xyz",
    });

    const parsed = new URL(authorizeUrl);
    expect(parsed.searchParams.get("response_type")).toBe("code");
    expect(parsed.searchParams.get("client_id")).toBe("client-abc");
    expect(parsed.searchParams.get("redirect_uri")).toBe(
      "https://gateway.example.com/api/oauth/callback",
    );
    expect(parsed.searchParams.get("state")).toBe("state-123");
    expect(parsed.searchParams.get("code_challenge")).toBe("challenge-xyz");
    expect(parsed.searchParams.get("code_challenge_method")).toBe("S256");
    expect(parsed.searchParams.get("scope")).toBe("read:tools write:items");
    expect(Date.parse(expiresAt)).toBeGreaterThan(Date.now() + 60_000);
  });

  it("exchanges authorization code, fetches client credentials, and redacts clientSecret on HTTP errors", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            access_token: "acc_code_1",
            refresh_token: "ref_code_1",
            token_type: "bearer",
            expires_in: 3600,
            scope: "read",
          }),
          { status: 200, headers: { "content-type": "application/json" } },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            error: "invalid_client",
            error_description: "Bad secret top_client_secret_999 rejected",
          }),
          { status: 401, headers: { "content-type": "application/json" } },
        ),
      );
    vi.stubGlobal("fetch", fetchMock);

    const cfg: OAuth2Config = {
      grantType: "authorization_code",
      authorizationUrl: "https://oauth.example.com/authorize",
      tokenUrl: "https://oauth.example.com/token",
      clientId: "cid-1",
      clientSecret: "top_client_secret_999",
    };

    const codeBundle = await exchangeAuthorizationCode({
      config: cfg,
      code: "auth-code-1",
      redirectUri: "https://gw.example.com/api/oauth/callback",
      codeVerifier: "verifier-1",
    });

    expect(codeBundle.accessToken).toBe("acc_code_1");
    expect(codeBundle.refreshToken).toBe("ref_code_1");
    expect(codeBundle.tokenType).toBe("Bearer");
    expect(codeBundle.expiresAt).toBeTruthy();

    await expect(
      fetchClientCredentialsToken({
        grantType: "client_credentials",
        tokenUrl: "https://oauth.example.com/token",
        clientId: "cid-1",
        clientSecret: "top_client_secret_999",
      }),
    ).rejects.toThrow(/\[REDACTED\]/);

    await expect(
      refreshAccessToken(cfg, "ref_code_1"),
    ).rejects.toBeInstanceOf(Error);
  });

  it("resolveServerAuthHeader handles none, bearer, valid oauth2, expired oauth2 auto-refresh, and missing consent", async () => {
    const baseRecord: McpServerRecord = {
      id: 1,
      alias: "notion",
      group_name: "Work",
      description: "",
      url: "https://mcp.notion.example/mcp",
      transport_type: "streamable-http",
      auth_type: "none",
      encrypted_auth: null,
      encrypted_oauth_config: null,
      encrypted_oauth_tokens: null,
      oauth_expires_at: null,
      tools_cache: "[]",
      status: "active",
      created_at: "2026-12-17 00:00:00",
      updated_at: "2026-12-17 00:00:00",
    };

    const db = createTokenMockDb();

    // 1) none
    const noneAuth = await resolveServerAuthHeader({
      db,
      record: baseRecord,
      encryptionKey: ENCRYPTION_KEY,
    });
    expect(noneAuth.authHeader).toBeUndefined();
    expect(noneAuth.secretsToRedact).toEqual([]);

    // 2) bearer
    const bearerCipher = await encryptSecret("Bearer b_secret_123", ENCRYPTION_KEY);
    const bearerAuth = await resolveServerAuthHeader({
      db,
      record: { ...baseRecord, auth_type: "bearer", encrypted_auth: bearerCipher },
      encryptionKey: ENCRYPTION_KEY,
    });
    expect(bearerAuth.authHeader).toBe("Bearer b_secret_123");
    expect(bearerAuth.secretsToRedact).toContain("Bearer b_secret_123");

    // 3) oauth2 with valid token (no network call)
    const oauthConfig: OAuth2Config = {
      grantType: "authorization_code",
      authorizationUrl: "https://oauth.example.com/authorize",
      tokenUrl: "https://oauth.example.com/token",
      clientId: "cid-1",
      clientSecret: "csec-1",
    };
    const encOAuthConfig = await encryptSecret(JSON.stringify(oauthConfig), ENCRYPTION_KEY);
    const validTokens: OAuth2TokenBundle = {
      accessToken: "valid_access_tok",
      refreshToken: "valid_refresh_tok",
      tokenType: "Bearer",
      expiresAt: new Date(Date.now() + 3600_000).toISOString(),
    };
    const encValidTokens = await encryptSecret(JSON.stringify(validTokens), ENCRYPTION_KEY);

    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);

    const oauthValid = await resolveServerAuthHeader({
      db,
      record: {
        ...baseRecord,
        auth_type: "oauth2",
        encrypted_oauth_config: encOAuthConfig,
        encrypted_oauth_tokens: encValidTokens,
        oauth_expires_at: validTokens.expiresAt ?? null,
      },
      encryptionKey: ENCRYPTION_KEY,
    });
    expect(oauthValid.authHeader).toBe("Bearer valid_access_tok");
    expect(fetchSpy).not.toHaveBeenCalled();

    // 4) oauth2 expiring within 60s -> auto-refresh & persist encrypted rotated token
    let updatedCipher: string | null = null;
    const updatingDb = createTokenMockDb((tokens) => {
      updatedCipher = tokens;
    });
    fetchSpy.mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          access_token: "refreshed_access_tok",
          refresh_token: "rotated_refresh_tok",
          token_type: "Bearer",
          expires_in: 3600,
        }),
        { status: 200, headers: { "content-type": "application/json" } },
      ),
    );

    const expiringTokens: OAuth2TokenBundle = {
      accessToken: "old_access_tok",
      refreshToken: "valid_refresh_tok",
      tokenType: "Bearer",
      expiresAt: new Date(Date.now() + 10_000).toISOString(),
    };
    const encExpiring = await encryptSecret(JSON.stringify(expiringTokens), ENCRYPTION_KEY);

    const refreshed = await resolveServerAuthHeader({
      db: updatingDb,
      record: {
        ...baseRecord,
        auth_type: "oauth2",
        encrypted_oauth_config: encOAuthConfig,
        encrypted_oauth_tokens: encExpiring,
        oauth_expires_at: expiringTokens.expiresAt ?? null,
      },
      encryptionKey: ENCRYPTION_KEY,
    });
    expect(refreshed.authHeader).toBe("Bearer refreshed_access_tok");
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    expect(updatedCipher).toBeTruthy();
    const persistedJson = JSON.parse(
      await decryptSecret(updatedCipher as unknown as string, ENCRYPTION_KEY),
    ) as OAuth2TokenBundle;
    expect(persistedJson.accessToken).toBe("refreshed_access_tok");
    expect(persistedJson.refreshToken).toBe("rotated_refresh_tok");

    // 5) authorization_code without tokens throws clear /admin prompt
    await expect(
      resolveServerAuthHeader({
        db,
        record: {
          ...baseRecord,
          auth_type: "oauth2",
          encrypted_oauth_config: encOAuthConfig,
          encrypted_oauth_tokens: null,
        },
        encryptionKey: ENCRYPTION_KEY,
      }),
    ).rejects.toThrow(/\/admin/);
  });

  it("coalesces concurrent refreshes per alias, recovers from cross-isolate D1 rotation races, and honors forceRefresh", async () => {
    const oauthConfig: OAuth2Config = {
      grantType: "authorization_code",
      authorizationUrl: "https://oauth.example.com/authorize",
      tokenUrl: "https://oauth.example.com/token",
      clientId: "cid-concurrent",
      clientSecret: "csec-concurrent",
    };
    const encOAuthConfig = await encryptSecret(JSON.stringify(oauthConfig), ENCRYPTION_KEY);
    const expiringTokens: OAuth2TokenBundle = {
      accessToken: "expiring_tok_1",
      refreshToken: "rotating_refresh_1",
      tokenType: "Bearer",
      expiresAt: new Date(Date.now() + 5_000).toISOString(),
    };
    const encExpiring = await encryptSecret(JSON.stringify(expiringTokens), ENCRYPTION_KEY);

    const record: McpServerRecord = {
      id: 7,
      alias: "slack",
      group_name: "Work",
      description: "",
      url: "https://mcp.slack.example/mcp",
      transport_type: "streamable-http",
      auth_type: "oauth2",
      encrypted_auth: null,
      encrypted_oauth_config: encOAuthConfig,
      encrypted_oauth_tokens: encExpiring,
      oauth_expires_at: expiringTokens.expiresAt ?? null,
      tools_cache: "[]",
      status: "active",
      created_at: "2026-12-17 00:00:00",
      updated_at: "2026-12-17 00:00:00",
    };

    let updateCalls = 0;
    const db = createTokenMockDb(() => {
      updateCalls++;
    });

    const fetchMock = vi.fn().mockImplementation(async () => {
      await new Promise((r) => setTimeout(r, 15));
      return new Response(
        JSON.stringify({
          access_token: "coalesced_new_tok",
          refresh_token: "rotating_refresh_2",
          token_type: "Bearer",
          expires_in: 3600,
        }),
        { status: 200, headers: { "content-type": "application/json" } },
      );
    });
    vi.stubGlobal("fetch", fetchMock);

    // 1) Concurrent calls share one single-flight refresh
    const [resA, resB] = await Promise.all([
      resolveServerAuthHeader({ db, record, encryptionKey: ENCRYPTION_KEY }),
      resolveServerAuthHeader({ db, record, encryptionKey: ENCRYPTION_KEY }),
    ]);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(updateCalls).toBe(1);
    expect(resA.authHeader).toBe("Bearer coalesced_new_tok");
    expect(resB.authHeader).toBe("Bearer coalesced_new_tok");

    // 2) Cross-isolate rotation race: upstream returns invalid_grant, D1 already holds rotated bundle
    const rotatedBundle: OAuth2TokenBundle = {
      accessToken: "isolate_rotated_tok",
      refreshToken: "isolate_rotated_refresh",
      tokenType: "Bearer",
      expiresAt: new Date(Date.now() + 3600_000).toISOString(),
    };
    const encRotated = await encryptSecret(JSON.stringify(rotatedBundle), ENCRYPTION_KEY);

    const raceDb = {
      prepare(sql: string) {
        return {
          bind() {
            return this;
          },
          async run() {
            return { success: true, meta: { changes: 0 } };
          },
          async first() {
            if (sql.includes("FROM mcp_servers")) {
              return {
                ...record,
                encrypted_oauth_tokens: encRotated,
                oauth_expires_at: rotatedBundle.expiresAt ?? null,
              };
            }
            return null;
          },
          async all() {
            return { results: [], success: true, meta: { changes: 0 } };
          },
        };
      },
    } as unknown as D1Database;

    fetchMock.mockResolvedValueOnce(
      new Response(JSON.stringify({ error: "invalid_grant" }), {
        status: 400,
        headers: { "content-type": "application/json" },
      }),
    );

    const raceRecovered = await resolveServerAuthHeader({
      db: raceDb,
      record: { ...record, alias: "slack-race" },
      encryptionKey: ENCRYPTION_KEY,
    });
    expect(raceRecovered.authHeader).toBe("Bearer isolate_rotated_tok");

    // 3) forceRefresh bypasses valid expiresAt
    fetchMock.mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          access_token: "forced_fresh_tok",
          refresh_token: "rotating_refresh_3",
          token_type: "Bearer",
          expires_in: 3600,
        }),
        { status: 200, headers: { "content-type": "application/json" } },
      ),
    );
    const forced = await resolveServerAuthHeader({
      db,
      record: {
        ...record,
        alias: "slack-force",
        encrypted_oauth_tokens: encRotated,
        oauth_expires_at: rotatedBundle.expiresAt ?? null,
      },
      encryptionKey: ENCRYPTION_KEY,
      forceRefresh: true,
    });
    expect(forced.authHeader).toBe("Bearer forced_fresh_tok");
  });
});
