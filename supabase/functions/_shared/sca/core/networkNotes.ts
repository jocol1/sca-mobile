import { z } from "npm:zod@4.4.3";
import { corePersonName } from "./person.ts";

/**
 * "Nguồn lực & Ảnh hưởng": what the user knows about one person on the network of the dossier they are viewing
 * (details, standout value, resources, extra notes). Kept per (dossier, person name) until the person becomes a Smart Contact.
 */
export const SCA_NETWORK_NOTE_MAX = 1000;
export const SCA_NETWORK_INFO_MAX = 200;
export const SCA_NETWORK_PHONE_MAX = 40;

export type ScaNetworkNote = {
  personKey: string;
  personName: string;
  highlight: string;
  resources: string;
  note: string;
  company: string;
  title: string;
  sector: string;
  phone: string;
  updatedAt: string;
};
export type ScaNetworkNoteInput = Pick<
  ScaNetworkNote,
  "personName" | "highlight" | "resources" | "note" | "company" | "title" | "sector" | "phone"
>;

/** Same person as the power map: honorifics and parentheticals do not make a second row. */
/**
 * A "Người được nhắc" entry is a whole sentence: "Lê Minh Tuấn (A Tuấn): Bí thư quận ủy…". The name is what comes before
 * the first colon (the key of the notes written about them); the rest is what is known. Without a colon a short text is
 * the name itself and a long one is cut at a word.
 */
export function splitMention(text: string): { name: string; detail: string } {
  const clean = text.replace(/\s+/g, " ").trim();
  const colon = clean.indexOf(":");
  if (colon > 0 && colon <= 90) return { name: clean.slice(0, colon).trim(), detail: clean.slice(colon + 1).trim() };
  if (clean.length <= 48) return { name: clean, detail: "" };
  const cut = clean.slice(0, 48).replace(/\s+\S*$/, "");
  return { name: `${cut}…`, detail: clean };
}

export function networkPersonKey(name: string): string {
  return corePersonName(name);
}

const text = (max: number) =>
  z
    .string()
    .trim()
    .catch("")
    .transform((value) => value.slice(0, max));

const inputSchema = z.object({
  personName: text(200),
  highlight: text(SCA_NETWORK_NOTE_MAX),
  resources: text(SCA_NETWORK_NOTE_MAX),
  note: text(SCA_NETWORK_NOTE_MAX),
  company: text(SCA_NETWORK_INFO_MAX),
  title: text(SCA_NETWORK_INFO_MAX),
  sector: text(SCA_NETWORK_INFO_MAX),
  phone: text(SCA_NETWORK_PHONE_MAX),
});

export function readNetworkNoteInput(value: unknown): ScaNetworkNoteInput {
  const parsed = inputSchema.parse(value ?? {});
  if (!parsed.personName) throw new Error("Thiếu tên người trong mạng lưới.");
  return parsed;
}

export function isEmptyNetworkNote(
  input: Pick<ScaNetworkNoteInput, "highlight" | "resources" | "note" | "company" | "title" | "sector" | "phone">,
): boolean {
  return !input.highlight && !input.resources && !input.note && !input.company && !input.title && !input.sector && !input.phone;
}

/** Map an AI-split draft onto this network person; empty AI fields keep what was already saved. */
export function networkNoteFromDraft(
  personName: string,
  fields: { key: string; value: string }[],
  saved?: Pick<ScaNetworkNoteInput, "highlight" | "resources" | "note" | "company" | "title" | "sector" | "phone">,
): ScaNetworkNoteInput {
  const first = (key: string) => fields.find((field) => field.key === key && field.value.trim())?.value.trim() ?? "";
  const join = (...keys: string[]) => keys.map(first).filter(Boolean).join("\n");
  return {
    personName,
    company: first("company") || saved?.company || "",
    title: first("title") || saved?.title || "",
    sector: first("sector") || saved?.sector || "",
    phone: first("phone") || saved?.phone || "",
    highlight: join("capability", "achievement", "strength") || saved?.highlight || "",
    resources: join("opportunity", "power_source") || saved?.resources || "",
    note: first("personal_note") || saved?.note || "",
  };
}

/** The text carried into a new Smart Contact's note so nothing written here is lost on "Add to Smart Contact". */
export function networkNoteForContact(
  input: Pick<ScaNetworkNoteInput, "highlight" | "resources" | "note">,
  labels: { highlight: string; resources: string; note: string },
): string {
  return [
    input.highlight && `${labels.highlight}: ${input.highlight}`,
    input.resources && `${labels.resources}: ${input.resources}`,
    input.note && `${labels.note}: ${input.note}`,
  ]
    .filter(Boolean)
    .join("\n");
}
