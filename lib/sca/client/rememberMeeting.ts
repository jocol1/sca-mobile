import { scaRequest } from "@/lib/sca/http";

/** Best-effort: calendar save already succeeded. */
export function rememberMeetingOnContacts(input: {
  eventId: string;
  title: string;
  start: string;
  location?: string | null;
  dossierIds: string[];
}): void {
  if (!input.eventId || input.dossierIds.length === 0) return;
  void scaRequest("/api/sca/meeting-history", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  }).catch(() => undefined);
}
