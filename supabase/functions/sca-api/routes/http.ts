import type { Context } from "https://esm.sh/hono@4.6.15";
import type { ContentfulStatusCode } from "https://esm.sh/hono@4.6.15/utils/http-status";
import type { SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";
import { scaErrorMessage } from "../app.ts";

export type ScaVariables = { userId: string; supabase: unknown; admin: unknown };
export type AppContext = Context<{ Variables: ScaVariables }>;

export function clientOf(c: AppContext): SupabaseClient {
  return c.get("supabase") as SupabaseClient;
}

export function adminOf(c: AppContext): SupabaseClient {
  return c.get("admin") as SupabaseClient;
}

export function fail(c: AppContext, err: unknown, status: ContentfulStatusCode) {
  return c.json({ error: scaErrorMessage(err) }, status);
}

/** AI not set up → 503, a model failure → 502. */
export function aiFail(c: AppContext, err: unknown) {
  const message = err instanceof Error ? err.message : "";
  const status: ContentfulStatusCode =
    err instanceof Error && (err.name === "ScaNotConfiguredError" || /SCA_SECRET_ENC_KEY|AI_KEY_SECRET/.test(message)) ? 503 : 502;
  return fail(c, err, status);
}
