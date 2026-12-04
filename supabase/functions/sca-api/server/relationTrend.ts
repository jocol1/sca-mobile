import type { SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";
import { dictionary } from "./viDictionary.ts";
import { dispatchChat } from "../../_shared/ai.ts";
import { runStage } from "../../_shared/ai.ts";
import { dossierHeadline } from "../../_shared/sca/core/person.ts";
import { parseRelationComment, readRelationTimeline, relationTrendUserMessage, SCA_RELATION_TREND_PROMPT, trendItemsFromContacts } from "../../_shared/sca/core/relationTimeline.ts";
import type { ScaDossier } from "../../_shared/sca/types.ts";
import { requireSmartContactChatStage } from "../../_shared/ai.ts";

const PREFIX = { relation: "relS_", coop: "relC_", trend: "relT_" } as const;

/** Vietnamese label of a choice, read straight from the dictionary (locales/i18n is a client module). */
function viLabel(key: string): string {
  const entry = (dictionary.sca as unknown as Record<string, { vi?: string; default?: string } | undefined>)[key];
  return entry?.vi ?? entry?.default ?? key;
}

/** "AI nhận xét" for the relationship timeline: 2–4 sentences from the milestones only. Not saved here. */
export async function writeRelationComment(admin: SupabaseClient, userId: string, dossier: ScaDossier): Promise<string> {
  const value = dossier.fields.find((field) => field.key === "psych_shift")?.value ?? "";
  const history = dossier.fields.filter((field) => field.key === "interaction").map((field) => field.value);
  const items = trendItemsFromContacts(history, readRelationTimeline(value).items);
  if (items.length === 0) throw new Error("Chưa có lần liên hệ nào để AI nhận xét.");
  // Vietnamese labels: the prompt is Vietnamese; the answer follows the user's SCA language (runStage).
  const input = relationTrendUserMessage(dossierHeadline(dossier), items, (kind, word) => viLabel(`${PREFIX[kind]}${word}`));
  const stage = await requireSmartContactChatStage(admin);
  const generated = await runStage(
    admin,
    stage,
    async (model, signal) => {
      const chat = await dispatchChat(
        model,
        [
          { role: "system" as const, content: SCA_RELATION_TREND_PROMPT },
          { role: "user" as const, content: input },
        ],
        { json: true, maxTokens: 600, signal },
      );
      return { value: chat.text, inputTokens: chat.inputTokens, outputTokens: chat.outputTokens };
    },
    { promptForHash: `sca-relation-trend:${dossier.id}:${input}`, userId },
  );
  const comment = parseRelationComment(generated.value);
  if (!comment) throw new Error("AI chưa nhận xét được. Thử lại.");
  return comment;
}
