import { corsHeaders, error, json } from "../_shared/cors.ts";
import { decryptSecret } from "../_shared/crypto.ts";
import { extractSystemPrompt, parseExtractJson } from "../_shared/extract.ts";
import { chatJson, type ProviderId } from "../_shared/providers.ts";
import { requireUser } from "../_shared/supabase.ts";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  try {
    const { admin, user } = await requireUser(req);
    if (req.method !== "POST") return error("Method not allowed", 405);
    const body = await req.json();
    const text = String(body.text ?? "").trim();
    const imageBase64 = String(body.imageBase64 ?? "").replace(/^data:[^;]+;base64,/, "").trim();
    const mimeType = String(body.mimeType ?? "image/jpeg").trim() || "image/jpeg";
    if (!text && !imageBase64) throw new Error("Dán ghi chú hoặc gửi ảnh danh thiếp.");
    if (text.length > 8000) throw new Error("Ghi chú tối đa 8000 ký tự.");
    if (imageBase64.length > 6_000_000) throw new Error("Ảnh quá lớn.");

    const { data: settings } = await admin.from("app_settings").select("extract_provider").eq("id", 1).maybeSingle();
    const provider = (settings?.extract_provider ?? "openai") as ProviderId;
    const { data: row, error: qErr } = await admin.from("ai_providers").select("*").eq("id", provider).maybeSingle();
    if (qErr || !row) throw new Error("Chưa cấu hình AI trên trang admin.");
    if (!row.enabled) throw new Error("Provider AI đang tắt. Bật trên trang admin.");
    if (!row.api_key_ciphertext) throw new Error("Chưa gắn API key trên trang admin.");
    if (!row.model) throw new Error("Chưa chọn model AI.");

    const apiKey = await decryptSecret(row.api_key_ciphertext);
    let tokensIn = 0;
    let tokensOut = 0;
    try {
      const chat = await chatJson({
        provider,
        model: row.model,
        apiKey,
        baseUrl: row.base_url || undefined,
        system: extractSystemPrompt(),
        user: text ||
          "Đọc ảnh danh thiếp / tài liệu liên hệ. Trả JSON các trường liên hệ (full_name, alias, phone, email, company, title, …).",
        image: imageBase64 ? { mimeType, base64: imageBase64 } : undefined,
      });
      tokensIn = chat.tokensIn;
      tokensOut = chat.tokensOut;
      const fields = parseExtractJson(chat.text);
      await admin.from("ai_usage").insert({
        user_id: user.id,
        provider,
        feature: imageBase64 ? "scan" : "extract",
        tokens_in: tokensIn,
        tokens_out: tokensOut,
        ok: true,
      });
      if (fields.length === 0) throw new Error("AI chưa tách được trường nào. Thử ảnh rõ hơn hoặc viết thêm ghi chú.");
      return json({ fields });
    } catch (err) {
      const message = err instanceof Error ? err.message : "AI lỗi.";
      await admin.from("ai_usage").insert({
        user_id: user.id,
        provider,
        feature: imageBase64 ? "scan" : "extract",
        tokens_in: tokensIn,
        tokens_out: tokensOut,
        ok: false,
        error: message.slice(0, 500),
      });
      throw err;
    }
  } catch (err) {
    return error(err instanceof Error ? err.message : "Lỗi ai-extract", 400);
  }
});
