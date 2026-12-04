import { scaRequest } from "@/lib/sca/http";
import { scaErrorText } from "@/lib/sca/i18n/scaText";

export async function demoteToSource(id: string | string[]): Promise<void> {
  const ids = (Array.isArray(id) ? id : [id]).map((item) => item.trim()).filter(Boolean).slice(0, 40);
  if (!ids.length) return;
  const response = await scaRequest("/api/sca/dossiers/demote", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(ids.length === 1 ? { id: ids[0] } : { ids }),
  });
  const body = (await response.json().catch(() => null)) as { error?: string } | null;
  if (!response.ok) throw new Error(scaErrorText(body?.error, "errorDemote"));
}
