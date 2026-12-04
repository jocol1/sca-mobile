import type { SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";
import { dispatchChat } from "../../_shared/ai.ts";
import { runStage } from "../../_shared/ai.ts";
import {
  meetingBriefUserMessage,
  parseMeetingBrief,
  SCA_MEETING_BRIEF_PROMPT,
  type ScaMeetingBrief,
} from "../../_shared/sca/core/meetingBrief.ts";
import type { ScaAdvisor } from "../../_shared/sca/core/advisors.ts";
import type { ScaAiAnalysis, ScaDossier } from "../../_shared/sca/types.ts";
import { requireSmartContactChatStage } from "../../_shared/ai.ts";

export async function writeMeetingBrief(
  admin: SupabaseClient,
  userId: string,
  dossier: ScaDossier,
  meeting: { title: string; when: string; location: string },
  analysis: ScaAiAnalysis | null,
  libraryText = "",
  advisor?: ScaAdvisor | null,
): Promise<ScaMeetingBrief> {
  const stage = await requireSmartContactChatStage(admin);
  const input = meetingBriefUserMessage(dossier, meeting, analysis, libraryText, advisor);
  const generated = await runStage(
    admin,
    stage,
    async (model, signal) => {
      const messages = [
        { role: "system" as const, content: SCA_MEETING_BRIEF_PROMPT },
        { role: "user" as const, content: input },
      ];
      const chat = await dispatchChat(model, messages, { json: true, maxTokens: 1200, signal });
      return { value: chat.text, inputTokens: chat.inputTokens, outputTokens: chat.outputTokens };
    },
    { promptForHash: `sca-meet-brief:${dossier.id}:${advisor?.id ?? ""}:${meeting.when}:${meeting.title}`, userId },
  );
  const brief = parseMeetingBrief(generated.value);
  if (!brief) throw new Error("AI chưa soạn được gợi ý cho buổi gặp này. Thử lại.");
  return brief;
}
