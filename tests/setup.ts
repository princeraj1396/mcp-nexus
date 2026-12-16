import { webcrypto } from "node:crypto";

// Node 18 does not expose globalThis.crypto by default; Cloudflare Workers and Node 19+ do.
if (!globalThis.crypto) {
  Object.defineProperty(globalThis, "crypto", {
    value: webcrypto,
    configurable: true,
  });
}
