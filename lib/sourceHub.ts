import { Platform } from "react-native";
import * as WebBrowser from "expo-web-browser";
import { supabase } from "./supabase";
import { SUPABASE_URL } from "./config";
import { extractFields, hasRequiredIdentity } from "./api";
import {
  IMPORT_FIELD_LABELS,
  parseCsvPreview,
  splitCsvLine,
  type CsvPreview,
  type ImportFieldKey,
} from "./csvImport";
import { GOOGLE_CONTACTS_REDIRECT } from "./oauth";
import { scaFetch } from "./sca/http";
import { createSource, importSources, type ImportContact, type ImportResult, type SourceEditKey } from "./sca/sources";
import type { ScaDraftField, ScaSavedField } from "./types";

export { IMPORT_FIELD_LABELS, parseCsvPreview };
export type { CsvPreview, ImportFieldKey };

export type ScaNote = {
  id: string;
  title: string;
  body: string;
  updatedAt: string;
};

export type ScaGoogleAccount = {
  id: string;
  email: string;
  status: string;
  lastSyncedAt: string | null;
  contactsCount: number;
};

export async function extractFromImage(input: {
  base64: string;
  mimeType?: string;
  hint?: string;
}): Promise<ScaDraftField[]> {
  const { data, error } = await supabase.functions.invoke("ai-extract", {
    body: {
      text: input.hint?.trim() || "",
      imageBase64: input.base64,
      mimeType: input.mimeType || "image/jpeg",
    },
  });
  if (error) throw new Error(error.message || "Không gọi được AI scan.");
  if (data?.error) throw new Error(String(data.error));
  const fields = Array.isArray(data?.fields) ? (data.fields as ScaDraftField[]) : [];
  if (!fields.length) throw new Error("AI chưa đọc được liên hệ từ ảnh.");
  return fields;
}

/** Fallback when ImagePicker did not return base64. */
export async function readUriAsBase64(uri: string): Promise<string> {
  const res = await fetch(uri);
  const blob = await res.blob();
  return await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Không đọc được ảnh."));
    reader.onloadend = () => {
      const raw = String(reader.result || "");
      const i = raw.indexOf(",");
      resolve(i >= 0 ? raw.slice(i + 1) : raw);
    };
    reader.readAsDataURL(blob);
  });
}

/** SCA field keys (scan / AI) → danh bạ columns. */
const FIELD_TO_SOURCE: Partial<Record<string, SourceEditKey>> = {
  full_name: "full_name",
  alias: "nickname",
  phone: "phone",
  email: "email",
  company: "company",
  title: "job_title",
  position: "job_title",
  sector: "industry",
  birth_date: "birthday",
  hometown: "city",
  address: "address",
};

function isoBirthday(raw: string): string {
  const value = raw.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
  const m = value.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/);
  return m ? `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}` : "";
}

/** Lưu kết quả scan/AI thành 1 liên hệ danh bạ; trả về key `source:ref`. */
export async function saveSourceFromFields(fields: ScaSavedField[], sourceText: string): Promise<string> {
  if (!hasRequiredIdentity(fields)) throw new Error("Cần bí danh hoặc tên rồi mới lưu.");
  const values: Partial<Record<SourceEditKey, string>> = {};
  const extra: string[] = [];
  for (const field of fields) {
    const value = field.value.trim();
    if (!value) continue;
    const target = FIELD_TO_SOURCE[field.key];
    if (target === "birthday") {
      const iso = isoBirthday(value);
      if (iso) values.birthday = iso;
      else extra.push(`Ngày sinh: ${value}`);
    } else if (target && !values[target]) values[target] = value;
    else extra.push(value);
  }
  if (!values.full_name) values.full_name = values.nickname ?? "";
  const notes = [...extra, sourceText.trim()].filter(Boolean).join("\n").slice(0, 4000);
  if (notes) values.notes = notes;
  return createSource(values);
}

export async function listNotes(): Promise<ScaNote[]> {
  const { data, error } = await supabase
    .from("sca_notes")
    .select("id, title, body, content, updated_at")
    .order("updated_at", { ascending: false });
  if (error) throw new Error("Không tải được ghi chú.");
  return (data ?? []).map((row) => ({
    id: row.id as string,
    title: String(row.title ?? ""),
    body: String(row.content ?? row.body ?? ""),
    updatedAt: String(row.updated_at),
  }));
}

export async function saveNote(input: { id?: string; title: string; body: string }): Promise<void> {
  const payload = JSON.stringify({ title: input.title.trim() || "Ghi chú", content: input.body.trim() });
  if (input.id) {
    await scaFetch(`/api/smart-contact-ai/notes/${encodeURIComponent(input.id)}`, { method: "PATCH", body: payload });
  } else {
    await scaFetch("/api/smart-contact-ai/notes", { method: "POST", body: payload });
  }
}

export async function deleteNote(id: string): Promise<void> {
  await scaFetch(`/api/smart-contact-ai/notes/${encodeURIComponent(id)}`, { method: "DELETE" });
}

export async function convertNoteToSource(note: ScaNote): Promise<string> {
  const fields = await extractFields(note.body || note.title);
  const kept = fields
    .filter((f) => f.value.trim())
    .map(({ key, value, kind, excerpt }) => ({ key, value, kind, excerpt }));
  return saveSourceFromFields(kept, (note.body || note.title).slice(0, 4000));
}

/* ---------- Google Contacts (token stays on the server) ---------- */

const GOOGLE_ORIGIN = `${SUPABASE_URL.replace(/\/$/, "")}/functions/v1/sca-api`;

function googleReturnUrl(): string {
  if (Platform.OS === "web" && typeof window !== "undefined") return `${window.location.origin}/source-google`;
  return GOOGLE_CONTACTS_REDIRECT;
}

export async function listGoogleAccounts(): Promise<ScaGoogleAccount[]> {
  const body = (await scaFetch("/api/smart-contact-ai/integrations")) as {
    google?: { id: string; email: string | null; status: string; lastSyncedAt: string | null; contactsCount: number }[];
  };
  return (body.google ?? []).map((row) => ({
    id: row.id,
    email: row.email ?? "Google",
    status: row.status,
    lastSyncedAt: row.lastSyncedAt,
    contactsCount: Number(row.contactsCount ?? 0),
  }));
}

/** Open Google consent, hand the code to sca-api; resolves to the connected email (null = cancelled). */
export async function connectGoogleAccount(): Promise<string | null> {
  const returnUrl = googleReturnUrl();
  const start = (await scaFetch(
    `/api/smart-contact-ai/integrations/google/start?origin=${encodeURIComponent(GOOGLE_ORIGIN)}&state=${encodeURIComponent(returnUrl)}`,
  )) as { authUrl?: string };
  if (!start.authUrl) throw new Error("Không mở được Google.");
  const result = await WebBrowser.openAuthSessionAsync(start.authUrl, returnUrl);
  if (result.type !== "success" || !("url" in result) || !result.url) return null;
  const url = new URL(result.url);
  const googleError = url.searchParams.get("error");
  if (googleError) throw new Error(googleError === "access_denied" ? "Bạn đã từ chối quyền danh bạ Google." : googleError);
  const code = url.searchParams.get("code");
  if (!code) throw new Error("Google không trả mã xác nhận.");
  const saved = (await scaFetch("/api/smart-contact-ai/integrations/google/callback", {
    method: "POST",
    body: JSON.stringify({ code, origin: GOOGLE_ORIGIN }),
  })) as { email?: string };
  return saved.email ?? "Google";
}

export async function syncGoogleAccount(id?: string): Promise<{ imported: number; scanned: number; duplicates: number }> {
  const body = (await scaFetch("/api/smart-contact-ai/integrations/google/sync", {
    method: "POST",
    body: JSON.stringify(id ? { id } : {}),
  })) as { imported?: number; scanned?: number; duplicates?: number };
  return { imported: Number(body.imported ?? 0), scanned: Number(body.scanned ?? 0), duplicates: Number(body.duplicates ?? 0) };
}

export async function deleteGoogleAccount(id: string): Promise<void> {
  await scaFetch(`/api/smart-contact-ai/integrations/google?id=${encodeURIComponent(id)}`, { method: "DELETE" });
}

/* ---------- File import (CSV / VCF / Excel) → one server call ---------- */

type FileKind = "csv" | "vcf" | "xlsx";

function kindOf(name: string): FileKind {
  const lower = name.toLowerCase();
  if (lower.endsWith(".vcf") || lower.endsWith(".vcard")) return "vcf";
  if (lower.endsWith(".xlsx") || lower.endsWith(".xls")) return "xlsx";
  return "csv";
}

async function excelToCsv(uri: string): Promise<string> {
  const { File } = await import("expo-file-system");
  const XLSX = await import("xlsx");
  const buffer = await new File(uri).arrayBuffer();
  const workbook = XLSX.read(buffer, { type: "array", cellDates: true });
  const sheetName = workbook.SheetNames.find((n) => n.toLowerCase() === "contacts") ?? workbook.SheetNames[0];
  if (!sheetName) throw new Error("File Excel không có sheet dữ liệu.");
  return XLSX.utils.sheet_to_csv(workbook.Sheets[sheetName]);
}

/** Đọc file → CSV text để preview/map (Excel cũng convert). */
export async function readContactsFileAsCsv(uri: string, fileName: string): Promise<string> {
  const kind = kindOf(fileName || uri);
  if (kind === "vcf") throw new Error("VCF không cần map cột — dùng nút nhập trực tiếp.");
  if (kind === "xlsx") return excelToCsv(uri);
  const { File } = await import("expo-file-system");
  return new File(uri).text();
}

export function contactsFromCsv(
  text: string,
  map: Record<Exclude<ImportFieldKey, "skip">, number>,
): ImportContact[] {
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  if (lines.length < 2) throw new Error("CSV cần header + ít nhất 1 dòng.");
  return lines.slice(1).map((line) => {
    const cols = splitCsvLine(line);
    const col = (idx: number) => (idx >= 0 ? (cols[idx] ?? "").trim() : "");
    return {
      full_name: col(map.full_name),
      phone: col(map.phone),
      email: col(map.email),
      company: col(map.company),
      job_title: col(map.title),
    };
  });
}

function matchVcf(block: string, re: RegExp): string {
  const m = block.match(re);
  return m?.[1]?.replace(/\\n/g, " ").trim() ?? "";
}

export function contactsFromVcf(text: string): ImportContact[] {
  return text
    .split(/BEGIN:VCARD/i)
    .slice(1)
    .map((card) => {
      const block = "BEGIN:VCARD" + card;
      const fullName =
        matchVcf(block, /^FN[;:](.+)$/im) ||
        (matchVcf(block, /^N[;:](.+)$/im) || "").split(";").filter(Boolean).reverse().join(" ");
      return {
        full_name: fullName,
        phone: matchVcf(block, /^TEL[^:]*:(.+)$/im),
        email: matchVcf(block, /^EMAIL[^:]*:(.+)$/im),
        company: matchVcf(block, /^ORG[^:]*:(.+)$/im).split(";")[0] ?? "",
        job_title: matchVcf(block, /^TITLE[^:]*:(.+)$/im),
      };
    });
}

/** VCF hoặc file không cần map cột: nhập thẳng. Trả số đã nhập / trùng / lỗi. */
export async function importContactsFile(uri: string, fileName: string): Promise<ImportResult> {
  const kind = kindOf(fileName || uri);
  const { File } = await import("expo-file-system");
  let contacts: ImportContact[];
  if (kind === "vcf") contacts = contactsFromVcf(await new File(uri).text());
  else {
    const csv = kind === "xlsx" ? await excelToCsv(uri) : await new File(uri).text();
    contacts = contactsFromCsv(csv, parseCsvPreview(csv).suggested);
  }
  return importSources({ fileName: fileName || "contacts", kind, contacts });
}

export async function importCsvWithMap(
  text: string,
  map: Record<Exclude<ImportFieldKey, "skip">, number>,
  fileName: string,
): Promise<ImportResult> {
  return importSources({ fileName: fileName || "contacts.csv", kind: kindOf(fileName), contacts: contactsFromCsv(text, map) });
}
