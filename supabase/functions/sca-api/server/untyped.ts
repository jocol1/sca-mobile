import type { SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";

/** Bypass generated Database types for SCA tables. */
export function fromSca(client: SupabaseClient, table: string) {
  return client.from(table as never);
}

export function rpcSca(client: SupabaseClient, fn: string, args: Record<string, unknown>) {
  return client.rpc(fn as never, args as never);
}
