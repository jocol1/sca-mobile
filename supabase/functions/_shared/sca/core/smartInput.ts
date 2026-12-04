import { SCA_SOURCE_MAX } from "../constants.ts";

export type SmartInputFileKind = "text" | "image" | "pdf" | "unsupported";

const TEXT_EXT = /\.(txt|md|csv|json)$/i;
const IMAGE_EXT = /\.(png|jpe?g|webp|gif|bmp|heic)$/i;

/** What the Smart Input file pickers can turn into a note. */
export function smartInputFileKind(file: { name: string; type: string }): SmartInputFileKind {
  const type = file.type.toLowerCase();
  if (type.startsWith("image/") || IMAGE_EXT.test(file.name)) return "image";
  if (type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf")) return "pdf";
  if (type.startsWith("text/") || type === "application/json" || TEXT_EXT.test(file.name)) return "text";
  return "unsupported";
}

/** Glue a new chunk under the current note, staying within the extract limit. */
export function appendSmartInput(current: string, chunk: string, max = SCA_SOURCE_MAX): string {
  const piece = chunk.trim();
  if (!piece) return current;
  const base = current.trim();
  return (base ? `${base}\n\n${piece}` : piece).slice(0, max);
}

type ScanLike = {
  full_name?: string | null;
  nickname?: string | null;
  job_title?: string | null;
  company?: string | null;
  department?: string | null;
  industry?: string | null;
  expertise?: string | null;
  phone?: string | null;
  email?: string | null;
  city?: string | null;
  notes?: string | null;
  ocrText?: string | null;
  summary?: string | null;
};

function line(label: string, value: string | null | undefined): string | null {
  const text = value?.trim();
  return text ? `${label}: ${text}` : null;
}

/** Card/document scan as a note the extract step can split into dossier fields. */
export function scanDraftToNote(draft: ScanLike): string {
  const lines = [
    line("Họ tên", draft.full_name),
    line("Bí danh", draft.nickname),
    line("Chức vụ", draft.job_title),
    line("Công ty", draft.company),
    line("Phòng ban", draft.department),
    line("Mảng", draft.industry ?? draft.expertise),
    line("Điện thoại", draft.phone),
    line("Email", draft.email),
    line("Thành phố", draft.city),
    draft.notes?.trim() || null,
    draft.ocrText?.trim() || draft.summary?.trim() || null,
  ].filter((row): row is string => Boolean(row));
  return lines.join("\n");
}
