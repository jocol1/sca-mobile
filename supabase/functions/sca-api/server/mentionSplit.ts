import type { SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";
import { dispatchChat } from "../../_shared/ai.ts";
import { runStage } from "../../_shared/ai.ts";
import { MENTION_SPLIT_MAX, mentionSplitUserMessage, parseMentionSplit, SCA_MENTION_SPLIT_PROMPT, type MentionParts } from "../../_shared/sca/core/mentionSplit.ts";
import { requireSmartContactChatStage } from "../../_shared/ai.ts";

/** The same sentence always splits the same way, so it is asked once per server process. */
const cache = new Map<string, MentionParts>();
const CACHE_MAX = 500;

export async function splitMentions(admin: SupabaseClient, userId: string, texts: string[]): Promise<MentionParts[]> {
  const unique = [...new Set(texts.map((text) => text.replace(/\s+/g, " ").trim()).filter(Boolean))].slice(0, MENTION_SPLIT_MAX);
  // An entry kept from before the company / sector were read has none of them: ask again.
  const missing = unique.filter((text) => typeof cache.get(text)?.company !== "string");
  if (missing.length > 0) {
    const stage = await requireSmartContactChatStage(admin);
    const input = mentionSplitUserMessage(missing);
    const generated = await runStage(
      admin,
      stage,
      async (model, signal) => {
        const chat = await dispatchChat(
          model,
          [
            { role: "system" as const, content: SCA_MENTION_SPLIT_PROMPT },
            { role: "user" as const, content: input },
          ],
          { json: true, maxTokens: 1800, signal },
        );
        return { value: chat.text, inputTokens: chat.inputTokens, outputTokens: chat.outputTokens };
      },
      { promptForHash: `sca-mention-split:${input}`, userId },
    );
    parseMentionSplit(generated.value, missing).forEach((parts, index) => {
      if (cache.size >= CACHE_MAX) cache.delete(cache.keys().next().value!);
      cache.set(missing[index]!, parts);
    });
  }
  return unique.map((text) => cache.get(text)!);
}
