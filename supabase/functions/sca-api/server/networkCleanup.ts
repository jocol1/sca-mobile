import type { SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";
import { dispatchChat } from "../../_shared/ai.ts";
import { runStage } from "../../_shared/ai.ts";
import { networkCleanupUserMessage, parseNetworkCleanup, SCA_NETWORK_CLEANUP_PROMPT, type CleanupPerson, type CleanupPlan } from "../../_shared/sca/core/networkCleanup.ts";
import { requireSmartContactChatStage } from "../../_shared/ai.ts";

/** Ask the AI who is the same person and which lines are not a person. Nothing is saved here. */
export async function planNetworkCleanup(admin: SupabaseClient, userId: string, people: CleanupPerson[]): Promise<CleanupPlan> {
  if (people.length < 1) return { merges: [], junk: [] };
  const stage = await requireSmartContactChatStage(admin);
  const input = networkCleanupUserMessage(people);
  const generated = await runStage(
    admin,
    stage,
    async (model, signal) => {
      const chat = await dispatchChat(
        model,
        [
          { role: "system" as const, content: SCA_NETWORK_CLEANUP_PROMPT },
          { role: "user" as const, content: input },
        ],
        { json: true, maxTokens: 2000, signal },
      );
      return { value: chat.text, inputTokens: chat.inputTokens, outputTokens: chat.outputTokens };
    },
    { promptForHash: `sca-network-cleanup:${input}`, userId },
  );
  return parseNetworkCleanup(generated.value, people);
}
