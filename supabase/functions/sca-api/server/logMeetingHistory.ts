import type { SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";
import { formatDateGMT7 } from "./dates.ts";
import { createInteraction } from "./interactionRepo.ts";
import { parseSourceParam } from "./parseParams.ts";
import { splitSourceKey } from "../../_shared/sca/core/fromDirectory.ts";
import { meetingHistoryExcerpt, meetingHistoryValue, upsertMeetingHistoryFields } from "../../_shared/sca/core/meetingHistory.ts";
import { getScaDossier, parseDossierId, updateScaDossier } from "./dossierRepo.ts";

const MAX_PEOPLE = 20;

export type MeetingHistoryInput = {
  eventId: string;
  title: string;
  start: string;
  location?: string | null;
  dossierIds: string[];
};

export function parseMeetingHistoryInput(body: unknown): MeetingHistoryInput {
  const raw = (body ?? {}) as {
    eventId?: unknown;
    title?: unknown;
    start?: unknown;
    location?: unknown;
    dossierIds?: unknown;
  };
  const eventId = parseDossierId(raw.eventId);
  const title = typeof raw.title === "string" ? raw.title.trim().slice(0, 200) : "";
  const start = typeof raw.start === "string" ? raw.start : "";
  if (!title) throw new Error("Thiếu tiêu đề cuộc hẹn.");
  if (Number.isNaN(Date.parse(start))) throw new Error("Thiếu thời gian cuộc hẹn.");
  const location = typeof raw.location === "string" ? raw.location.trim().slice(0, 200) : "";
  const ids = Array.isArray(raw.dossierIds) ? raw.dossierIds.slice(0, MAX_PEOPLE).map((id) => parseDossierId(id)) : [];
  return { eventId, title, start, location, dossierIds: [...new Set(ids)] };
}

/** Writes the meeting onto each Smart person's history; Source history too when the dossier has a source. */
export async function logMeetingHistory(
  client: SupabaseClient,
  ownerId: string,
  input: MeetingHistoryInput,
): Promise<void> {
  const excerpt = meetingHistoryExcerpt(input.eventId);
  const start = new Date(input.start);
  const value = meetingHistoryValue(formatDateGMT7(start), input.title, input.location);
  const content = [input.title.trim(), input.location?.trim()].filter(Boolean).join(" · ");
  for (const id of input.dossierIds) {
    const dossier = await getScaDossier(client, ownerId, id);
    if (!dossier) continue;
    const next = upsertMeetingHistoryFields(dossier.fields, excerpt, value);
    if (next.fields !== dossier.fields) {
      await updateScaDossier(client, ownerId, id, { sourceText: dossier.sourceText, fields: next.fields });
    }
    if (!next.added || !dossier.sourceKey) continue;
    const source = splitSourceKey(dossier.sourceKey);
    const parsed = source ? parseSourceParam(source.source) : null;
    if (!source || !parsed) continue;
    try {
      await createInteraction(client, ownerId, {
        source: parsed,
        sourceRef: source.source_ref,
        kind: "meet",
        content,
        occurredAt: start.toISOString(),
      });
    } catch {
      /* Source history is best-effort */
    }
  }
}
