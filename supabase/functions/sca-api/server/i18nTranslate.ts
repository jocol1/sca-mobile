import type { SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";
import { dispatchChat } from "../../_shared/ai.ts";
import { runStage } from "../../_shared/ai.ts";
import { scaSourceCatalog, type ScaSourceEntry } from "./i18nCatalog.ts";
import { keysToTranslate, parseTranslationBatch, SCA_LANG_ENGLISH, type ScaAiLang } from "../../_shared/sca/i18n/core.ts";
import { requireSmartContactChatStage } from "../../_shared/ai.ts";
import { listUiTranslations, saveAiTranslations } from "./i18nRepo.ts";

const BATCH = 60;
const GLOSSARY_MAX = 40;

const PROMPT = (language: string) => `You translate the user interface of "Smart Contact AI", a relationship-intelligence module of a Vietnamese real-estate CRM, into ${language}.
Each item has a Vietnamese source (vi) and an English source (en); they mean the same thing. Translate the meaning naturally for a business user.
Rules:
- Keep every {placeholder} exactly as written (same names, same braces).
- Do not translate proper names, brand names (Smart Contact, Zalo, Google), codes, phone numbers or URLs.
- Historical strategist terms (Quân sư, Minh chủ, Tể tướng, names like Gia Cát Lượng) use the established term in ${language}.
- Keep it as short as the source; buttons stay short.
- Follow the glossary when a term appears.
Return JSON only, no markdown: {"translations":{"<id>":"<text>"}} with every id you were given.`;

/** Next batch of missing or stale texts for one language → AI → stored. Returns what is left. */
export async function translateNextBatch(
  admin: SupabaseClient,
  userId: string,
  lang: ScaAiLang,
  max = 120,
): Promise<{ translated: number; remaining: number }> {
  const catalog = scaSourceCatalog();
  const stored = await listUiTranslations(admin, lang);
  if (!stored.available) throw new Error("Chưa có bảng bản dịch. Chạy migration sca_i18n rồi thử lại.");
  const saved = new Map(stored.rows.map((row) => [row.id, row.hash]));
  const todo = keysToTranslate(catalog, saved);
  if (todo.length === 0) return { translated: 0, remaining: 0 };

  const byId = new Map(catalog.map((entry) => [entry.id, entry]));
  const glossary = stored.rows
    .filter((row) => row.status === "approved" && row.text.length <= 40)
    .slice(0, GLOSSARY_MAX)
    .map((row) => `${byId.get(row.id)?.vi ?? row.id} → ${row.text}`);

  const stage = await requireSmartContactChatStage(admin);
  let translated = 0;
  const picked = todo.slice(0, max).map((id) => byId.get(id)).filter((entry): entry is ScaSourceEntry => Boolean(entry));
  for (let start = 0; start < picked.length; start += BATCH) {
    const batch = picked.slice(start, start + BATCH);
    const input = JSON.stringify({
      glossary,
      items: batch.map((entry) => ({ id: entry.id, vi: entry.vi, en: entry.en })),
    });
    const generated = await runStage(
      admin,
      stage,
      async (model, signal) => {
        const chat = await dispatchChat(
          model,
          [
            { role: "system" as const, content: PROMPT(SCA_LANG_ENGLISH[lang]) },
            { role: "user" as const, content: input },
          ],
          { json: true, maxTokens: 4000, signal },
        );
        return { value: chat.text, inputTokens: chat.inputTokens, outputTokens: chat.outputTokens };
      },
      { promptForHash: `sca-i18n:${lang}:${input}`, userId },
    );
    // The English source carries the placeholders the translation must keep.
    const texts = parseTranslationBatch(generated.value, new Map(batch.map((entry) => [entry.id, entry.en || entry.vi])));
    const rows = batch.filter((entry) => texts[entry.id]).map((entry) => ({ id: entry.id, hash: entry.hash, text: texts[entry.id]! }));
    await saveAiTranslations(admin, lang, rows);
    translated += rows.length;
    if (rows.length === 0) break;
  }
  return { translated, remaining: Math.max(0, todo.length - translated) };
}
