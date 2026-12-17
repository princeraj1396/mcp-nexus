# Module Breakdown — `MAH-Phase-02` (`429`/`5xx` Error Classification & Read-Only Discovery Retry)

- **Phase:** `MAH-Phase-02`
- **Last Updated:** `2026-12-17`

---

## 1. `src/proxy/transport.ts`

- **`parseRetryAfterSeconds(rawHeader)`:** Parses integer-seconds or HTTP-date `Retry-After` headers safely, bounded `[1, 3600]`.
- **`formatUpstreamHttpError(status, retryAfterHeader)`:** Formats explicit human/agent guidance for HTTP `429`, `502`, `503`, and `504` upstream responses.
- **`createSafeFetch(initialOrigin, authHeader)`:** Intercepts `429`, `502`, `503`, and `504`, safely cancels upstream response streams, and throws the formatted error cleanly.
- **`connectWithDualTransport(...)`:** Propagates `401` and `429` immediately without hammering the endpoint with SSE fallback.

---

## 2. `src/proxy/client.ts`

- **`isTransientDiscoveryError(error)`:** Classifies `502`/`503`/`504` and transient network errors while rejecting `4xx`, `429`, and SSRF/redirect errors.
- **`discoverRemoteMcpOnce` & `discoverRemoteMcp`:** Performs 1 bounded `250ms` retry on idempotent `tools/list` transient failures while leaving `executeRemoteTool` mutation-safe (no blind `5xx` retry).
