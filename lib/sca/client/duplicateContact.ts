import { scaRequest } from "@/lib/sca/http";
import { duplicateSaveInput } from "@/lib/sca/core/person";
import type { ScaDossier } from "@/lib/sca/types";
import { scaErrorText } from "@/lib/sca/i18n/scaText";

/** Save a copy of this Smart Contact as a new person (not linked to the same source row). */
export async function duplicateContact(dossier: ScaDossier): Promise<ScaDossier> {
  const response = await scaRequest("/api/sca/dossiers", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(duplicateSaveInput(dossier)),
  });
  const body = (await response.json().catch(() => null)) as { dossier?: ScaDossier; error?: string } | null;
  if (!response.ok || !body?.dossier) throw new Error(scaErrorText(body?.error, "errorDuplicate"));
  return body.dossier;
}
