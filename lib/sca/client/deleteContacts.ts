import { scaRequest } from "@/lib/sca/http";
import { scaErrorText } from "@/lib/sca/i18n/scaText";

/** Delete Smart Contacts for good (up to 40 at a time). */
export async function deleteContacts(ids: string[]): Promise<void> {
  const list = ids.map((item) => item.trim()).filter(Boolean).slice(0, 40);
  if (!list.length) return;
  const response = await scaRequest("/api/sca/dossiers/delete", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ ids: list }),
  });
  const body = (await response.json().catch(() => null)) as { error?: string } | null;
  if (!response.ok) throw new Error(scaErrorText(body?.error, "errorDelete"));
}
