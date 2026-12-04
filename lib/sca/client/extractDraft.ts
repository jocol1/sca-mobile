import { scaRequest } from "@/lib/sca/http";
import { currentScaDraftContext } from "@/lib/sca/assistantBridge";
import type { ScaDraftField, ScaSavedField } from "@/lib/sca/types";
import { scaErrorText } from "@/lib/sca/i18n/scaText";

/**
 * AI-split a note into dossier fields; throws the server message on failure.
 * Sends the person being added to (chosen in Smart Input, else the one on screen), so the AI knows
 * who "anh ấy" is and adds only what is new.
 */
export async function extractScaDraft(note: string, target?: ScaSavedField[] | null): Promise<ScaDraftField[]> {
  const existing = (target ?? currentScaDraftContext())?.map(({ key, value, kind }) => ({ key, value, kind }));
  const response = await scaRequest("/api/sca/extract", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(existing?.length ? { text: note.trim(), existing } : { text: note.trim() }),
  });
  const body = (await response.json().catch(() => null)) as { fields?: ScaDraftField[]; error?: string } | null;
  if (!response.ok) throw new Error(scaErrorText(body?.error, "errorGeneric"));
  return body?.fields ?? [];
}
