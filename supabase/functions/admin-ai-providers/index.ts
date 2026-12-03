import { corsHeaders, error, json } from "../_shared/cors.ts";
import { decryptSecret, encryptSecret, last4 } from "../_shared/crypto.ts";
import { pingProvider, type ProviderId } from "../_shared/providers.ts";
import { requireAdmin } from "../_shared/supabase.ts";

const IDS = new Set(["openai", "gemini", "anthropic"]);

async function listProviders(admin: Awaited<ReturnType<typeof requireAdmin>>["admin"]) {
  const [{ data: providers }, { data: settings }] = await Promise.all([
    admin.from("ai_providers").select("id, enabled, model, base_url, api_key_last4, updated_at").order("id"),
    admin.from("app_settings").select("extract_provider").eq("id", 1).maybeSingle(),
  ]);
  return json({
    providers: providers ?? [],
    extractProvider: settings?.extract_provider ?? "openai",
  });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  try {
    const { admin } = await requireAdmin(req);
    if (req.method === "GET") return await listProviders(admin);
    if (req.method !== "POST") return error("Method not allowed", 405);
    const body = await req.json().catch(() => ({}));
    const action = String(body.action ?? "");
    // functions.invoke defaults to POST — empty/list = same as GET
    if (!action || action === "list") return await listProviders(admin);

    if (action === "save") {
      const id = String(body.id ?? "") as ProviderId;
      if (!IDS.has(id)) throw new Error("Provider không hợp lệ.");
      const patch: Record<string, unknown> = {
        enabled: Boolean(body.enabled),
        model: String(body.model ?? "").trim(),
        base_url: String(body.base_url ?? "").trim(),
      };
      const apiKey = String(body.api_key ?? "").trim();
      if (apiKey) {
        patch.api_key_ciphertext = await encryptSecret(apiKey);
        patch.api_key_last4 = last4(apiKey);
      }
      const { error: upErr } = await admin.from("ai_providers").update(patch).eq("id", id);
      if (upErr) throw new Error(upErr.message);
      return json({ ok: true });
    }

    if (action === "setExtractProvider") {
      const id = String(body.id ?? "");
      if (!IDS.has(id)) throw new Error("Provider không hợp lệ.");
      const { error: upErr } = await admin.from("app_settings").update({ extract_provider: id }).eq("id", 1);
      if (upErr) throw new Error(upErr.message);
      return json({ ok: true });
    }

    if (action === "test") {
      const id = String(body.id ?? "") as ProviderId;
      if (!IDS.has(id)) throw new Error("Provider không hợp lệ.");
      const { data: row, error: qErr } = await admin.from("ai_providers").select("*").eq("id", id).maybeSingle();
      if (qErr || !row) throw new Error(qErr?.message ?? "Không thấy provider.");
      let apiKey = String(body.api_key ?? "").trim();
      if (!apiKey) {
        if (!row.api_key_ciphertext) throw new Error("Chưa có API key.");
        apiKey = await decryptSecret(row.api_key_ciphertext);
      }
      const model = String(body.model ?? row.model ?? "").trim();
      const baseUrl = String(body.base_url ?? row.base_url ?? "");
      const text = await pingProvider({ provider: id, model, apiKey, baseUrl });
      return json({ ok: true, sample: text });
    }

    throw new Error("Action không hỗ trợ.");
  } catch (err) {
    return error(err instanceof Error ? err.message : "Lỗi admin-ai-providers", 400);
  }
});
