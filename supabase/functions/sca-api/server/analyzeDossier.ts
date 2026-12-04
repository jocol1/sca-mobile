import type { SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";
import { dispatchChat } from "../../_shared/ai.ts";
import { runStage } from "../../_shared/ai.ts";
import { dossierForAnalysis, parseAnalysis, scaAnalyzePrompt } from "../../_shared/sca/core/analyze.ts";
import { scaTodayDate } from "../../_shared/sca/core/prompt.ts";
import type { ScaAiAnalysis, ScaDossier } from "../../_shared/sca/types.ts";
import { requireSmartContactChatStage } from "../../_shared/ai.ts";

/**
 * "AI phân tích": proposals for the AI + user tabs, plus the two AI-written tabs.
 * `extra` is what the user just typed or said ("Thêm thông tin"), read together with the dossier.
 */
export async function analyzeDossier(
  admin: SupabaseClient,
  userId: string,
  dossier: ScaDossier,
  extra?: string,
  libraryText = "",
  /** Picked documents only: the dossier's own fields and notes are left out of what the AI reads. */
  documentsOnly = false,
): Promise<ScaAiAnalysis> {
  const stage = await requireSmartContactChatStage(admin);
  const input = dossierForAnalysis(dossier, extra, libraryText, documentsOnly);
  const system = scaAnalyzePrompt();
  const generated = await runStage(
    admin,
    stage,
    async (model, signal) => {
      const messages = [
        { role: "system" as const, content: system },
        { role: "user" as const, content: input },
      ];
      const chat = await dispatchChat(model, messages, { json: true, maxTokens: 8000, signal });
      return { value: chat.text, inputTokens: chat.inputTokens, outputTokens: chat.outputTokens };
    },
    { promptForHash: `sca-analyze:${scaTodayDate()}:${dossier.id}:${input}`, userId },
  );
  const analysis = parseAnalysis(generated.value, dossier.fields, new Date().toISOString());
  if (!analysis) throw new Error("AI chưa phân tích được hồ sơ này. Thử lại.");
  return analysis;
}
