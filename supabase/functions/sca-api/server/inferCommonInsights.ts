import type { SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";
import { dispatchChat } from "../../_shared/ai.ts";
import { runStage } from "../../_shared/ai.ts";
import { compactInsightCard, parseCommonInsights, SCA_COMMON_INSIGHTS_PROMPT, type CommonInsight } from "../../_shared/sca/core/commonInsights.ts";
import type { ScaDossier } from "../../_shared/sca/types.ts";
import { requireSmartContactChatStage } from "../../_shared/ai.ts";

const PEOPLE_MAX = 40;

function richest(dossiers: ScaDossier[]): ScaDossier[] {
  if (dossiers.length <= PEOPLE_MAX) return dossiers;
  return [...dossiers].sort((left, right) => right.fields.length - left.fields.length).slice(0, PEOPLE_MAX);
}

export async function inferCommonInsights(
  admin: SupabaseClient,
  userId: string,
  dossiers: ScaDossier[],
): Promise<{ similarities: CommonInsight[]; opportunities: CommonInsight[] }> {
  const picked = richest(dossiers);
  if (picked.length < 2) return { similarities: [], opportunities: [] };
  const stage = await requireSmartContactChatStage(admin);
  const generated = await runStage(
    admin,
    stage,
    async (model, signal) => {
      const chat = await dispatchChat(
        model,
        [
          { role: "system", content: SCA_COMMON_INSIGHTS_PROMPT },
          { role: "user", content: picked.map(compactInsightCard).join("\n") },
        ],
        { json: true, maxTokens: 2000, signal },
      );
      return { value: chat.text, inputTokens: chat.inputTokens, outputTokens: chat.outputTokens };
    },
    { promptForHash: `sca-common-insights:${picked.length}`, userId },
  );
  return parseCommonInsights(generated.value, new Set(picked.map((item) => item.id)));
}
