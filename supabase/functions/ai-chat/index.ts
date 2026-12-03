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
    const question = String(body.question ?? "").trim();
    const context = String(body.context ?? "").trim().slice(0, 6000);
    const dossierName = String(body.dossierName ?? "liên hệ").trim();
    if (!question) throw new Error("Nhập câu hỏi.");
    if (question.length > 4000) throw new Error("Câu hỏi tối đa 4000 ký tự.");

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
        system: [
          "Bạn là Chat AI của Smart Contact (CRM quan hệ).",
          "Trả JSON: {\"answer\":\"...\",\"fields\":[{\"key\":\"...\",\"value\":\"...\",\"kind\":\"fact|observation|hypothesis\",\"excerpt\":\"...\"}]}.",
          "answer: trả lời ngắn tiếng Việt, dùng context hồ sơ nếu có.",
          "fields: chỉ đề xuất field chắc chắn cần ghi vào hồ sơ (có thể []).",
          extractSystemPrompt(),
        ].join(" "),
        user: [
          `Hồ sơ: ${dossierName}`,
          context ? `Context:\n${context}` : "Không có context hồ sơ.",
          `Câu hỏi / ghi chú:\n${question}`,
        ].join("\n\n"),
      });
      tokensIn = chat.tokensIn;
      tokensOut = chat.tokensOut;
      const cleaned = chat.text.trim().replace(/^```json\s*/i, "").replace(/```$/i, "").trim();
      let answer = "";
      let fields = parseExtractJson(chat.text);
      try {
        const parsed = JSON.parse(cleaned) as { answer?: unknown; fields?: unknown };
        answer = String(parsed.answer ?? "").trim();
        if (Array.isArray(parsed.fields)) {
          fields = parseExtractJson(JSON.stringify({ fields: parsed.fields }));
        }
      } catch {
        answer = cleaned.slice(0, 1200);
      }
      if (!answer) answer = fields.length ? `Đề xuất ${fields.length} field cho ${dossierName}.` : "Chưa có câu trả lời rõ.";

      await admin.from("ai_usage").insert({
        user_id: user.id,
        provider,
        feature: "chat",
        tokens_in: tokensIn,
        tokens_out: tokensOut,
        ok: true,
      });
      return json({ answer, fields });
    } catch (err) {
      const message = err instanceof Error ? err.message : "AI lỗi.";
      await admin.from("ai_usage").insert({
        user_id: user.id,
        provider,
        feature: "chat",
        tokens_in: tokensIn,
        tokens_out: tokensOut,
        ok: false,
        error: message.slice(0, 500),
      });
      throw err;
    }
  } catch (err) {
    return error(err instanceof Error ? err.message : "Lỗi ai-chat", 400);
  }
});
