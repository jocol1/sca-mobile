import { corsHeaders, error, json } from "../_shared/cors.ts";
import { requireAdmin } from "../_shared/supabase.ts";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  try {
    const { admin } = await requireAdmin(req);
    const since = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();
    const [users, dossiers, usage, settings, providers] = await Promise.all([
      admin.from("profiles").select("id", { count: "exact", head: true }),
      admin.from("sca_dossiers").select("id", { count: "exact", head: true }).is("archived_at", null),
      admin.from("ai_usage").select("id, ok, provider, created_at").gte("created_at", since).order("created_at", { ascending: false }).limit(100),
      admin.from("app_settings").select("extract_provider").eq("id", 1).maybeSingle(),
      admin.from("ai_providers").select("id, enabled, model, api_key_last4"),
    ]);
    const rows = usage.data ?? [];
    return json({
      users: users.count ?? 0,
      dossiers: dossiers.count ?? 0,
      aiCalls7d: rows.length,
      aiOk7d: rows.filter((row) => row.ok).length,
      extractProvider: settings.data?.extract_provider ?? "openai",
      providers: providers.data ?? [],
      recentUsage: rows.slice(0, 30),
    });
  } catch (err) {
    return error(err instanceof Error ? err.message : "Lỗi admin-stats", 401);
  }
});
