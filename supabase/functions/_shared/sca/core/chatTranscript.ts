import type { ScaDossier } from "../types.ts";
import { dossierHeadline, dossierMeta } from "./person.ts";
import type { ScaSourceHit } from "./search.ts";

type TranscriptMessage = {
  role: "user" | "assistant";
  text: string;
  people?: ScaDossier[];
  sources?: ScaSourceHit[];
  reasons?: Record<string, string>;
  error?: boolean;
};

function stamp(now: Date): string {
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${pad(now.getDate())}/${pad(now.getMonth() + 1)}/${now.getFullYear()} ${pad(now.getHours())}:${pad(now.getMinutes())}`;
}

function personName(dossier: ScaDossier): string {
  return dossierHeadline(dossier) || (dossier.displayName ?? "").trim() || "Người";
}

function sourceName(hit: ScaSourceHit): string {
  const full = hit.full_name?.trim() ?? "";
  const nick = hit.nickname?.trim() ?? "";
  if (nick && full && nick.toLowerCase() !== full.toLowerCase()) return `${nick} (${full})`;
  return nick || full || "Người";
}

/**
 * The SCA assistant conversation as a plain-text note (saved to Ghi chú to read later):
 * who said what, plus the people each answer suggested and why.
 */
export function chatToNote(messages: TranscriptMessage[], now = new Date()): { title: string; content: string } {
  const lines: string[] = [];
  for (const message of messages) {
    if (message.error) continue;
    const text = (message.text ?? "").trim();
    const people = (message.people ?? []).filter(Boolean);
    const sources = (message.sources ?? []).filter(Boolean);
    if (!text && people.length === 0 && sources.length === 0) continue;
    lines.push(`${message.role === "user" ? "Bạn" : "Trợ lý"}: ${text}`);
    for (const dossier of people) {
      const meta = dossierMeta(dossier);
      const detail = [meta.title, meta.company].filter(Boolean).join(" · ");
      const reason = dossier.id ? message.reasons?.[dossier.id] : undefined;
      lines.push(`  • ${personName(dossier)}${detail ? ` (${detail})` : ""}${reason ? ` – ${reason}` : ""}`);
    }
    for (const hit of sources) {
      const detail = [hit.job_title, hit.company, hit.city].filter(Boolean).join(" · ");
      lines.push(`  • ${sourceName(hit)}${detail ? ` (${detail})` : ""} [Nguồn liên hệ]`);
    }
    lines.push("");
  }
  return { title: `Trợ lý SCA – ${stamp(now)}`, content: lines.join("\n").trim() };
}
