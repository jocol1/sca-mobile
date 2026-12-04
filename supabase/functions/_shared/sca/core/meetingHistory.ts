import { SCA_FIELD_MAX } from "../constants.ts";
import type { ScaSavedField } from "../types.ts";
import { writeHistoryEntry } from "./review.ts";

export function meetingHistoryExcerpt(eventId: string): string {
  return `cal:${eventId}`;
}

export function meetingHistoryValue(when: string, title: string, location?: string | null): string {
  const note = [title.trim(), location?.trim()].filter(Boolean).join(" · ");
  return writeHistoryEntry(when, note || "Cuộc hẹn");
}

/** Same calendar event rewrites its history row; a new event appends one. */
export function upsertMeetingHistoryFields(
  fields: ScaSavedField[],
  excerpt: string,
  value: string,
  max = SCA_FIELD_MAX,
): { fields: ScaSavedField[]; added: boolean } {
  const index = fields.findIndex((field) => field.key === "interaction" && field.excerpt === excerpt);
  if (index >= 0) {
    if (fields[index]?.value === value) return { fields, added: false };
    const next = fields.slice();
    next[index] = { ...next[index]!, value };
    return { fields: next, added: false };
  }
  if (fields.length >= max) return { fields, added: false };
  return {
    fields: [...fields, { key: "interaction", value, kind: "fact", excerpt }],
    added: true,
  };
}
