import type { SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";
import { z } from "npm:zod@4.4.3";
import { dispatchChat } from "../../_shared/ai.ts";
import { runStage } from "../../_shared/ai.ts";
import { SCA_FIELD_MAX, SCA_SOURCE_MAX, SCA_VALUE_MAX } from "../../_shared/sca/constants.ts";
import { requireSmartContactChatStage } from "../../_shared/ai.ts";
import { scaExtractPrompt, scaToday } from "../../_shared/sca/core/prompt.ts";
import { parseDraft } from "../../_shared/sca/core/parseDraft.ts";
import { knownPeopleDirectory } from "../../_shared/sca/core/person.ts";
import { linkDraftToKnownPeople } from "../../_shared/sca/core/powerMap.ts";
import { listScaDossiers } from "./dossierRepo.ts";
import { SCA_FIELD_KEYS, SCA_KINDS, type ScaDossier, type ScaDraftField, type ScaSavedField } from "../../_shared/sca/types.ts";

export function assertSourceText(text: unknown): string {
  if (typeof text !== "string") throw new Error("Dán một đoạn chat trước.");
  const source = text.trim();
  if (!source) throw new Error("Dán một đoạn chat trước.");
  if (source.length > SCA_SOURCE_MAX) {
    throw new Error(`Đoạn chat tối đa ${SCA_SOURCE_MAX} ký tự.`);
  }
  return source;
}

const existingFieldSchema = z.object({
  key: z.enum(SCA_FIELD_KEYS),
  value: z.string().trim().min(1).transform((value) => value.slice(0, SCA_VALUE_MAX)),
  kind: z.enum(SCA_KINDS).catch("fact"),
});

/** The person on screen, sent by the browser only as context for the model; bad rows are dropped. */
export function parseExistingFields(value: unknown): Pick<ScaSavedField, "key" | "value" | "kind">[] {
  if (!Array.isArray(value)) return [];
  const out: Pick<ScaSavedField, "key" | "value" | "kind">[] = [];
  for (const item of value) {
    const parsed = existingFieldSchema.safeParse(item);
    if (parsed.success) out.push(parsed.data);
    if (out.length >= SCA_FIELD_MAX) break;
  }
  return out;
}

export async function extractScaFields(
  admin: SupabaseClient,
  userId: string,
  sourceText: string,
  existing: Pick<ScaSavedField, "key" | "value" | "kind">[] = [],
): Promise<ScaDraftField[]> {
  const stage = await requireSmartContactChatStage(admin);
  const known = await listScaDossiers(admin, userId).catch((): ScaDossier[] => []);
  const exclude = existing.flatMap((field) => (field.key === "full_name" || field.key === "alias" ? [field.value] : []));
  const system = scaExtractPrompt({ today: scaToday(), existing, knownPeople: knownPeopleDirectory(known, exclude) });
  const generated = await runStage(
    admin,
    stage,
    async (model, signal) => {
      const messages = [
        { role: "system" as const, content: system },
        { role: "user" as const, content: sourceText },
      ];
      try {
        const chat = await dispatchChat(model, messages, { json: true, maxTokens: 8000, signal });
        return { value: chat.text, inputTokens: chat.inputTokens, outputTokens: chat.outputTokens };
      } catch {
        const chat = await dispatchChat(model, messages, { maxTokens: 8000, signal });
        return { value: chat.text, inputTokens: chat.inputTokens, outputTokens: chat.outputTokens };
      }
    },
    { promptForHash: `sca-dossier:${system}\n${sourceText}`, userId },
  );
  const fields = parseDraft(generated.value);
  if (fields.length === 0) {
    throw new Error("Đoạn này chưa tách được trường nào. Hãy viết rõ tên người và việc vừa xảy ra.");
  }
  return linkDraftToKnownPeople(fields, known);
}
