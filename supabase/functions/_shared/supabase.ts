import { createClient, type SupabaseClient, type User } from "https://esm.sh/@supabase/supabase-js@2.49.1";

export function serviceClient(): SupabaseClient {
  const url = Deno.env.get("SUPABASE_URL") ?? "";
  const key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

export function userClient(authHeader: string): SupabaseClient {
  const url = Deno.env.get("SUPABASE_URL") ?? "";
  const anon = Deno.env.get("SUPABASE_ANON_KEY") ?? "";
  return createClient(url, anon, {
    global: { headers: { Authorization: authHeader } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export async function requireUser(req: Request): Promise<{ user: User; authHeader: string; admin: SupabaseClient }> {
  const authHeader = req.headers.get("Authorization") ?? "";
  if (!authHeader.startsWith("Bearer ")) throw new Error("Chưa đăng nhập.");
  const admin = serviceClient();
  const jwt = authHeader.slice(7);
  const { data, error } = await admin.auth.getUser(jwt);
  if (error || !data.user) throw new Error("Phiên đăng nhập hết hạn.");
  const { data: profile } = await admin.from("profiles").select("disabled_at, role").eq("id", data.user.id).maybeSingle();
  if (profile?.disabled_at) throw new Error("Tài khoản đã bị khóa.");
  return { user: data.user, authHeader, admin };
}

export async function requireAdmin(req: Request) {
  const ctx = await requireUser(req);
  const { data: profile } = await ctx.admin.from("profiles").select("role, disabled_at").eq("id", ctx.user.id).maybeSingle();
  if (!profile || profile.role !== "admin" || profile.disabled_at) throw new Error("Không có quyền admin.");
  return ctx;
}
