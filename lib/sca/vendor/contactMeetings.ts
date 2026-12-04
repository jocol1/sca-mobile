/** CRM calendar row, only the fields these helpers read. Full calendar types stay in the web app (T1.1). */
type CalendarEventWithDetails = { deleted_at?: string | null; description?: string | null };

/** Events made from SCA carry each Smart person as /sca?id=<uuid> in the description. */
const CONTACT_ID = /\/sca\?id=([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})/gi;
const CONTACT_PATH = /(?:https?:\/\/\S*)?\/sca\?id=[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi;

export function dossierIdsOf(event: { description?: string | null }): string[] {
  const text = event.description ?? "";
  const ids: string[] = [];
  const seen = new Set<string>();
  CONTACT_ID.lastIndex = 0;
  for (const match of text.matchAll(CONTACT_ID)) {
    const id = match[1];
    const key = id.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    ids.push(id);
  }
  return ids;
}

export function dossierIdOf(event: { description?: string | null }): string | null {
  return dossierIdsOf(event)[0] ?? null;
}

export function contactPathOf(event: { description?: string | null }): string | null {
  const id = dossierIdOf(event);
  return id ? `/sca?id=${id}` : null;
}

/** Keep Smart ids on the event for the meetings page, without putting them in the visible form. */
export function withContactLinks(description: string, dossierIds: string[]): string {
  const ids = [...new Set(dossierIds.map((id) => id.trim()).filter(Boolean))];
  CONTACT_PATH.lastIndex = 0;
  const note = description.replace(CONTACT_PATH, "").replace(/\n{3,}/g, "\n\n").trim();
  if (ids.length === 0) return note;
  const paths = ids.map((id) => `/sca?id=${id}`).join("\n");
  return note ? `${note}\n${paths}` : paths;
}

export function withContactLink(description: string, dossierId: string): string {
  return withContactLinks(description, dossierId ? [dossierId] : []);
}

export function isContactMeeting(event: CalendarEventWithDetails): boolean {
  return !event.deleted_at && dossierIdsOf(event).length > 0;
}
