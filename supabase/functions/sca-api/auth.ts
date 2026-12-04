import type { SupabaseClient, User } from "https://esm.sh/@supabase/supabase-js@2.49.1";
import { serviceClient, userClient } from "../_shared/supabase.ts";
import { ScaAccountCheckError, ScaBlockedError, type ScaAuthContext } from "./app.ts";

export async function authenticateSca(authorization: string | undefined): Promise<ScaAuthContext | null> {
  if (!authorization?.startsWith("Bearer ")) return null;
  const jwt = authorization.slice("Bearer ".length).trim();
  if (!jwt) return null;
  const admin = serviceClient();
  const { data, error } = await admin.auth.getUser(jwt);
  if (error || !data.user) return null;
  const supabase = userClient(authorization);
  await assertAccountOpen(supabase, data.user);
  return { user: { id: data.user.id }, supabase, admin };
}

async function assertAccountOpen(supabase: SupabaseClient, user: User): Promise<void> {
  const { data, error } = await supabase.from("profiles").select("disabled_at").eq("id", user.id).maybeSingle();
  if (error) throw new ScaAccountCheckError();
  if (data && (data as { disabled_at?: string | null }).disabled_at) throw new ScaBlockedError();
}
