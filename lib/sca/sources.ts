import { scaFetch } from "./http";
import { contactSourceKey, fieldsFromDirectoryRow, splitSourceKey } from "./core/fromDirectory";
import type { ScaDossier } from "../types";

/** Danh bạ (Sources) on sca-api `/sai/*` — web `smart-contact-ai` contacts. */
export type SourceRow = {
  source: string;
  source_ref: string;
  full_name: string;
  nickname: string | null;
  job_title: string | null;
  company: string | null;
  industry: string | null;
  phone: string | null;
  phone_landline: string | null;
  email: string | null;
  address: string | null;
  city: string | null;
  birthday: string | null;
  notes: string | null;
  zalo: string | null;
  sectors: string[];
  updated_at: string | null;
};

export const SOURCE_EDIT_KEYS = [
  "full_name",
  "nickname",
  "phone",
  "email",
  "company",
  "job_title",
  "industry",
  "birthday",
  "city",
  "address",
  "notes",
] as const;
export type SourceEditKey = (typeof SOURCE_EDIT_KEYS)[number];

export const SOURCE_EDIT_LABELS: Record<SourceEditKey, string> = {
  full_name: "Họ tên",
  nickname: "Tên gọi / bí danh",
  phone: "Số điện thoại",
  email: "Email",
  company: "Công ty",
  job_title: "Chức vụ",
  industry: "Ngành",
  birthday: "Ngày sinh (YYYY-MM-DD)",
  city: "Thành phố",
  address: "Địa chỉ",
  notes: "Ghi chú",
};

export const SOURCES_KEY = ["sca", "sources"] as const;
export const SOURCE_SMART_KEYS = ["sca", "sources", "smart"] as const;
export const sourceKeyOf = (row: Pick<SourceRow, "source" | "source_ref">) => contactSourceKey(row.source, row.source_ref);
export const sourceHref = (key: string) => `/source-contact/${encodeURIComponent(key)}`;
export const isMutableSource = (source: string) => source === "external";

function refPath(key: string): string {
  const parts = splitSourceKey(key);
  if (!parts) throw new Error("Liên hệ không hợp lệ.");
  return `${encodeURIComponent(parts.source)}/${encodeURIComponent(parts.source_ref)}`;
}

/** Newest first, so people just synced, scanned or added show at the top. */
export async function listSources(): Promise<SourceRow[]> {
  const body = (await scaFetch("/api/smart-contact-ai/directory?limit=1000&sortBy=updated_at&sortDir=desc")) as {
    rows?: SourceRow[];
  };
  return body.rows ?? [];
}

/** Keys (`source:ref`) already promoted to Smart. */
export async function listSmartSourceKeys(): Promise<string[]> {
  const body = (await scaFetch("/api/smart-contact-ai/smart-people")) as {
    items?: { source: string; sourceRef: string }[];
  };
  return (body.items ?? []).map((item) => contactSourceKey(item.source, item.sourceRef));
}

export async function getSource(key: string): Promise<SourceRow> {
  const body = (await scaFetch(`/api/smart-contact-ai/contacts/${refPath(key)}`)) as { row?: SourceRow };
  if (!body.row) throw new Error("Không tìm thấy liên hệ");
  return body.row;
}

export function cleanSourceInput(values: Partial<Record<SourceEditKey, string>>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const key of SOURCE_EDIT_KEYS) {
    const value = values[key];
    if (value !== undefined) out[key] = value.trim();
  }
  if (out.birthday && !/^\d{4}-\d{2}-\d{2}$/.test(out.birthday)) throw new Error("Ngày sinh cần dạng YYYY-MM-DD.");
  return out;
}

export async function createSource(values: Partial<Record<SourceEditKey, string>>): Promise<string> {
  const input = cleanSourceInput(values);
  if (!input.full_name) throw new Error("Cần nhập họ tên.");
  const body = (await scaFetch("/api/smart-contact-ai/contacts", {
    method: "POST",
    body: JSON.stringify(input),
  })) as { source: string; source_ref: string };
  return contactSourceKey(body.source, body.source_ref);
}

export async function updateSource(key: string, values: Partial<Record<SourceEditKey, string>>): Promise<void> {
  const input = cleanSourceInput(values);
  if (input.full_name === "") throw new Error("Cần nhập họ tên.");
  await scaFetch(`/api/smart-contact-ai/contacts/${refPath(key)}`, { method: "PATCH", body: JSON.stringify(input) });
}

export async function deleteSource(key: string): Promise<void> {
  await scaFetch(`/api/smart-contact-ai/contacts/${refPath(key)}`, { method: "DELETE" });
}

export type PromoteOutcome = {
  created: number;
  reused: number;
  failed: number;
  results: { source: string; source_ref: string; ok: boolean; code?: string; dossierId?: string }[];
};

export const PROMOTE_CODE_TEXT: Record<string, string> = {
  need_identity: "thiếu tên",
  pending_dup: "đang nghi trùng",
  not_found: "không tìm thấy",
  save_failed: "lưu lỗi",
};

export async function promoteSources(keys: string[]): Promise<PromoteOutcome> {
  const contacts = keys
    .map(splitSourceKey)
    .filter((item): item is { source: string; source_ref: string } => Boolean(item))
    .slice(0, 50);
  if (!contacts.length) throw new Error("Chọn liên hệ trước.");
  return (await scaFetch("/api/sca/dossiers/promote", {
    method: "POST",
    body: JSON.stringify({ contacts }),
  })) as PromoteOutcome;
}

export function promoteSummary(outcome: PromoteOutcome): string {
  const parts = [];
  if (outcome.created) parts.push(`Đã nâng ${outcome.created} người lên Smart`);
  if (outcome.reused) parts.push(`${outcome.reused} người đã có sẵn`);
  const failed = outcome.results.filter((item) => !item.ok);
  if (failed.length) {
    const reasons = [...new Set(failed.map((item) => PROMOTE_CODE_TEXT[item.code ?? ""] ?? "lỗi"))].join(", ");
    parts.push(`${failed.length} người không nâng được (${reasons})`);
  }
  return parts.join(". ") || "Không có thay đổi.";
}

export type SourceDuplicate = {
  id: string;
  score: number;
  reason: string;
  a: SourceRow | null;
  b: SourceRow | null;
};

export async function listSourceDuplicates(scan: boolean): Promise<SourceDuplicate[]> {
  const body = (await scaFetch(`/api/smart-contact-ai/duplicates${scan ? "?scan=1" : ""}`)) as { rows?: SourceDuplicate[] };
  return (body.rows ?? []).filter((row) => row.a && row.b);
}

export async function ignoreSourceDuplicate(id: string): Promise<void> {
  await scaFetch("/api/smart-contact-ai/duplicates/ignore", { method: "POST", body: JSON.stringify({ id }) });
}

export type ImportContact = {
  full_name: string;
  phone?: string;
  email?: string;
  company?: string;
  job_title?: string;
  notes?: string;
  city?: string;
};

/** Most rows one import takes (same cap as the server). */
export const IMPORT_MAX_ROWS = 5000;

export type ImportResult = { imported: number; failed: number; duplicates: number };

export async function importSources(input: {
  fileName: string;
  kind: "csv" | "vcf" | "xlsx";
  contacts: ImportContact[];
}): Promise<ImportResult> {
  const contacts = input.contacts.filter((row) => row.full_name.trim());
  if (!contacts.length) throw new Error("Không có dòng nào có họ tên để nhập.");
  if (contacts.length > IMPORT_MAX_ROWS) {
    throw new Error(`File có ${contacts.length} dòng. Mỗi lần nhập tối đa ${IMPORT_MAX_ROWS} dòng, hãy tách file.`);
  }
  const body = (await scaFetch("/api/smart-contact-ai/integrations/import", {
    method: "POST",
    body: JSON.stringify({ ...input, contacts }),
  })) as { imported?: number; failed?: number; duplicates?: number };
  return { imported: Number(body.imported ?? 0), failed: Number(body.failed ?? 0), duplicates: Number(body.duplicates ?? 0) };
}

/** "Đã nhập 120 liên hệ. Bỏ qua 15 người đã có (trùng SĐT, email hoặc tên)." */
export function importSummary(result: ImportResult, from?: string): string {
  const parts = [`Đã nhập ${result.imported} liên hệ${from ? ` từ ${from}` : ""}.`];
  if (result.duplicates) parts.push(`Bỏ qua ${result.duplicates} người đã có (trùng SĐT, email hoặc tên).`);
  if (result.failed) parts.push(`${result.failed} dòng lỗi hoặc thiếu họ tên.`);
  return parts.join(" ");
}

/** Shape the list row widgets expect (`ContactListRow`, `dossierMatchesQuery`). */
export function sourceAsDossier(row: SourceRow): ScaDossier {
  const fields = fieldsFromDirectoryRow(row).map((field) => ({ ...field, excerpt: field.value }));
  if (row.birthday) fields.push({ key: "birth_date", value: row.birthday, kind: "fact", excerpt: row.birthday });
  return {
    id: sourceKeyOf(row),
    displayName: row.full_name || row.nickname || "",
    sourceText: row.notes ?? "",
    fields: fields as ScaDossier["fields"],
    createdAt: row.updated_at ?? "",
    stage: "source",
  };
}
