// Cloudflare Pages Functions catch-all adapter delegating all routes to Hono app

import app from "../src/index";
import type { Env } from "../src/types";

export interface PagesFunctionContext {
  request: Request;
  env: Partial<Env> & Record<string, unknown>;
  waitUntil?: (promise: Promise<unknown>) => void;
  passThroughOnException?: () => void;
  props?: Record<string, unknown>;
}

type HonoExecutionCtx = NonNullable<Parameters<typeof app.fetch>[2]>;

export function onRequest(
  context: PagesFunctionContext,
): Response | Promise<Response> {
  const executionCtx = {
    waitUntil: (promise: Promise<unknown>): void => {
      context.waitUntil?.(promise);
    },
    passThroughOnException: (): void => {
      context.passThroughOnException?.();
    },
    props: context.props ?? {},
  } as HonoExecutionCtx;

  return app.fetch(context.request, context.env as Env, executionCtx);
}
