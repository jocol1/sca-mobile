import { supabase } from "./supabase";
import { extractFields, listDossiers, saveDossier } from "./api";
import {
  IMPORT_FIELD_LABELS,
  parseCsvPreview,
  splitCsvLine,
  type CsvPreview,
  type ImportFieldKey,
} from "./csvImport";
import { fieldsFromValues, hasRequiredIdentity } from "./api";
import type { ScaDossier, ScaDraftField, ScaSavedField } from "./types";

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
  expiresAt: string | null;
};

async function ownerId(): Promise<string> {
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) throw new Error("Chưa đăng nhập.");
  return data.user.id;
}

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

export async function saveSourceFromFields(
  fields: ScaSavedField[],
  sourceText: string,
): Promise<ScaDossier> {
  if (!hasRequiredIdentity(fields)) throw new Error("Cần bí danh hoặc tên rồi mới lưu.");
  return saveDossier({ sourceText, fields, stage: "source" });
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

export async function saveNote(input: { id?: string; title: string; body: string }): Promise<ScaNote> {
  const userId = await ownerId();
  const text = input.body.trim();
  const payload = {
    owner_id: userId,
    title: input.title.trim() || "Ghi chú",
    body: text,
    content: text,
    entry_mode: "free",
  };
  const query = input.id
    ? supabase.from("sca_notes").update(payload).eq("id", input.id)
    : supabase.from("sca_notes").insert(payload);
  const { data, error } = await query.select("id, title, body, content, updated_at").single();
  if (error || !data) throw new Error("Không lưu được ghi chú.");
  return {
    id: data.id as string,
    title: String(data.title ?? ""),
    body: String(data.content ?? data.body ?? ""),
    updatedAt: String(data.updated_at),
  };
}

export async function deleteNote(id: string): Promise<void> {
  const { error } = await supabase.from("sca_notes").delete().eq("id", id);
  if (error) throw new Error("Không xóa được ghi chú.");
}

export async function convertNoteToSource(note: ScaNote): Promise<ScaDossier> {
  const fields = await extractFields(note.body || note.title);
  const kept = fields
    .filter((f) => f.value.trim())
    .map(({ key, value, kind, excerpt }) => ({ key, value, kind, excerpt }));
  return saveSourceFromFields(kept, (note.body || note.title).slice(0, 8000));
}

export async function listGoogleAccounts(): Promise<ScaGoogleAccount[]> {
  const { data, error } = await supabase
    .from("sca_google_accounts")
    .select("id, email, expires_at")
    .order("created_at", { ascending: false });
  if (error) throw new Error("Không tải được tài khoản Google.");
  return (data ?? []).map((row) => ({
    id: row.id as string,
    email: String(row.email ?? ""),
    expiresAt: (row.expires_at as string | null) ?? null,
  }));
}

export async function upsertGoogleAccount(input: {
  email: string;
  accessToken: string;
  refreshToken?: string;
  expiresAt?: string | null;
}): Promise<void> {
  const userId = await ownerId();
  const { error } = await supabase.from("sca_google_accounts").upsert(
    {
      owner_id: userId,
      email: input.email.trim().toLowerCase(),
      access_token: input.accessToken,
      refresh_token: input.refreshToken ?? "",
      expires_at: input.expiresAt ?? null,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "owner_id,email" },
  );
  if (error) throw new Error("Không lưu được tài khoản Google.");
}

export async function deleteGoogleAccount(id: string): Promise<void> {
  const { error } = await supabase.from("sca_google_accounts").delete().eq("id", id);
  if (error) throw new Error("Không ngắt được Google.");
}

export type GoogleSyncProgress = { phase: "fetch" | "import"; done: number; total: number };

export async function syncGoogleContacts(
  accountId: string,
  onProgress?: (p: GoogleSyncProgress) => void,
): Promise<{ imported: number; skipped: number; fetched: number }> {
  const { data: acc, error } = await supabase
    .from("sca_google_accounts")
    .select("access_token, refresh_token, email")
    .eq("id", accountId)
    .maybeSingle();
  if (error || !acc?.access_token) throw new Error("Không có token Google.");

  let token = String(acc.access_token);
  let people = await fetchGoogleConnections(token, (done) => onProgress?.({ phase: "fetch", done, total: 0 }));
  if (people === "unauthorized" && acc.refresh_token) {
    token = await refreshGoogleAccessToken(String(acc.refresh_token));
    await supabase.from("sca_google_accounts").update({ access_token: token }).eq("id", accountId);
    people = await fetchGoogleConnections(token, (done) => onProgress?.({ phase: "fetch", done, total: 0 }));
    if (people === "unauthorized") throw new Error("Google hết hạn — kết nối lại.");
  } else if (people === "unauthorized") {
    throw new Error("Google hết hạn — kết nối lại.");
  }
  return importGooglePeople(people, String(acc.email || "google"), onProgress);
}

type GooglePerson = {
  names?: { displayName?: string; givenName?: string }[];
  emailAddresses?: { value?: string }[];
  phoneNumbers?: { value?: string }[];
  organizations?: { name?: string; title?: string }[];
};

async function fetchGoogleConnections(
  accessToken: string,
  onPage?: (fetched: number) => void,
): Promise<GooglePerson[] | "unauthorized"> {
  const out: GooglePerson[] = [];
  let pageToken: string | undefined;
  do {
    const qs = new URLSearchParams({
      personFields: "names,emailAddresses,phoneNumbers,organizations",
      pageSize: "200",
    });
    if (pageToken) qs.set("pageToken", pageToken);
    const url = `https://people.googleapis.com/v1/people/me/connections?${qs}`;
    const res = await fetch(url, { headers: { Authorization: `Bearer ${accessToken}` } });
    if (res.status === 401) return "unauthorized";
    const body = await res.json();
    if (!res.ok) throw new Error(body?.error?.message || `Google People lỗi ${res.status}`);
    const batch = Array.isArray(body.connections) ? (body.connections as GooglePerson[]) : [];
    out.push(...batch);
    onPage?.(out.length);
    pageToken = typeof body.nextPageToken === "string" && body.nextPageToken ? body.nextPageToken : undefined;
  } while (pageToken);
  return out;
}

async function refreshGoogleAccessToken(refreshToken: string): Promise<string> {
  const { GOOGLE_OAUTH_CLIENT_ID } = await import("./config");
  const body = new URLSearchParams({
    client_id: GOOGLE_OAUTH_CLIENT_ID,
    grant_type: "refresh_token",
    refresh_token: refreshToken,
  });
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body,
  });
  const json = await res.json();
  if (!res.ok || !json.access_token) throw new Error(json?.error_description || "Refresh Google thất bại.");
  return String(json.access_token);
}

async function importGooglePeople(
  people: GooglePerson[],
  accountEmail: string,
  onProgress?: (p: GoogleSyncProgress) => void,
): Promise<{ imported: number; skipped: number; fetched: number }> {
  const existing = await listDossiers("source").catch(() => [] as ScaDossier[]);
  const phones = new Set(
    existing
      .map((d) => (d.fields.find((f) => f.key === "phone")?.value || "").replace(/\D/g, ""))
      .filter((p) => p.length >= 8),
  );
  const emails = new Set(
    existing
      .map((d) => (d.fields.find((f) => f.key === "email")?.value || "").trim().toLowerCase())
      .filter(Boolean),
  );

  let imported = 0;
  let skipped = 0;
  const total = people.length;
  for (let i = 0; i < people.length; i++) {
    const person = people[i];
    const fullName = person.names?.[0]?.displayName || person.names?.[0]?.givenName || "";
    const email = person.emailAddresses?.[0]?.value || "";
    const phone = person.phoneNumbers?.[0]?.value || "";
    const company = person.organizations?.[0]?.name || "";
    const title = person.organizations?.[0]?.title || "";
    const fields = fieldsFromValues({
      full_name: fullName,
      email,
      phone,
      company,
      title,
    });
    if (!hasRequiredIdentity(fields)) {
      skipped += 1;
      onProgress?.({ phase: "import", done: i + 1, total });
      continue;
    }
    const phoneKey = phone.replace(/\D/g, "");
    const emailKey = email.trim().toLowerCase();
    if ((phoneKey.length >= 8 && phones.has(phoneKey)) || (emailKey && emails.has(emailKey))) {
      skipped += 1;
      onProgress?.({ phase: "import", done: i + 1, total });
      continue;
    }
    const sourceText = [`Google:${accountEmail}`, fullName, phone, email, company].filter(Boolean).join("\n").slice(0, 8000);
    await saveDossier({ sourceText, fields, stage: "source" });
    if (phoneKey.length >= 8) phones.add(phoneKey);
    if (emailKey) emails.add(emailKey);
    imported += 1;
    onProgress?.({ phase: "import", done: i + 1, total });
  }
  return { imported, skipped, fetched: total };
}

/** Parse simple CSV (header name,phone,email,company) or VCF into source dossiers. */
export async function importContactsText(raw: string): Promise<number> {
  const text = raw.trim();
  if (!text) throw new Error("Chưa có nội dung file.");
  if (/BEGIN:VCARD/i.test(text)) return importVcf(text);
  return importCsv(text);
}

/** Đọc file đã chọn (CSV / VCF / Excel) rồi import Contact Source. */
export async function importContactsFile(uri: string, fileName: string): Promise<number> {
  const { File } = await import("expo-file-system");
  const name = (fileName || uri).toLowerCase();
  const file = new File(uri);
  if (name.endsWith(".vcf") || name.endsWith(".vcard")) {
    return importVcf(await file.text());
  }
  if (name.endsWith(".csv") || name.endsWith(".txt")) {
    return importCsv(await file.text());
  }
  if (name.endsWith(".xlsx") || name.endsWith(".xls")) {
    const XLSX = await import("xlsx");
    const buffer = await file.arrayBuffer();
    const workbook = XLSX.read(buffer, { type: "array", cellDates: true });
    const sheetName =
      workbook.SheetNames.find((n) => n.toLowerCase() === "contacts") ?? workbook.SheetNames[0];
    if (!sheetName) throw new Error("File Excel không có sheet dữ liệu.");
    const csv = XLSX.utils.sheet_to_csv(workbook.Sheets[sheetName]);
    return importCsv(csv);
  }
  const text = await file.text();
  return importContactsText(text);
}

/** Đọc file → CSV text để preview/map (Excel cũng convert). */
export async function readContactsFileAsCsv(uri: string, fileName: string): Promise<string> {
  const { File } = await import("expo-file-system");
  const name = (fileName || uri).toLowerCase();
  const file = new File(uri);
  if (name.endsWith(".vcf") || name.endsWith(".vcard")) {
    throw new Error("VCF không cần map cột — dùng nút nhập trực tiếp.");
  }
  if (name.endsWith(".xlsx") || name.endsWith(".xls")) {
    const XLSX = await import("xlsx");
    const buffer = await file.arrayBuffer();
    const workbook = XLSX.read(buffer, { type: "array", cellDates: true });
    const sheetName =
      workbook.SheetNames.find((n) => n.toLowerCase() === "contacts") ?? workbook.SheetNames[0];
    if (!sheetName) throw new Error("File Excel không có sheet dữ liệu.");
    return XLSX.utils.sheet_to_csv(workbook.Sheets[sheetName]);
  }
  return file.text();
}

export async function importCsvWithMap(
  text: string,
  map: Record<Exclude<ImportFieldKey, "skip">, number>,
  onProgress?: (done: number, total: number) => void,
): Promise<number> {
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  if (lines.length < 2) throw new Error("CSV cần header + ít nhất 1 dòng.");
  const dataLines = lines.slice(1);
  let imported = 0;
  for (let i = 0; i < dataLines.length; i++) {
    const cols = splitCsvLine(dataLines[i]);
    const col = (idx: number) => (idx >= 0 ? cols[idx] ?? "" : "");
    const values = {
      full_name: col(map.full_name),
      phone: col(map.phone),
      email: col(map.email),
      company: col(map.company),
      title: col(map.title),
    };
    const fields = fieldsFromValues(values);
    if (!hasRequiredIdentity(fields)) {
      onProgress?.(i + 1, dataLines.length);
      continue;
    }
    await saveDossier({
      sourceText: Object.values(values).filter(Boolean).join(" | ").slice(0, 8000) || values.full_name,
      fields,
      stage: "source",
    });
    imported += 1;
    onProgress?.(i + 1, dataLines.length);
  }
  return imported;
}

async function importCsv(text: string): Promise<number> {
  const preview = parseCsvPreview(text);
  return importCsvWithMap(text, preview.suggested);
}

async function importVcf(text: string): Promise<number> {
  const cards = text.split(/BEGIN:VCARD/i).slice(1);
  let imported = 0;
  for (const card of cards) {
    const block = "BEGIN:VCARD" + card;
    const fullName = matchVcf(block, /^FN[;:](.+)$/im) || matchVcf(block, /^N[;:](.+)$/im)?.split(";").filter(Boolean).reverse().join(" ");
    const phone = matchVcf(block, /^TEL[^:]*:(.+)$/im);
    const email = matchVcf(block, /^EMAIL[^:]*:(.+)$/im);
    const org = matchVcf(block, /^ORG[^:]*:(.+)$/im);
    const title = matchVcf(block, /^TITLE[^:]*:(.+)$/im);
    const fields = fieldsFromValues({
      full_name: fullName,
      phone,
      email,
      company: org?.split(";")[0],
      title,
    });
    if (!hasRequiredIdentity(fields)) continue;
    await saveDossier({
      sourceText: [fullName, phone, email, org].filter(Boolean).join("\n").slice(0, 8000),
      fields,
      stage: "source",
    });
    imported += 1;
  }
  return imported;
}

function matchVcf(block: string, re: RegExp): string {
  const m = block.match(re);
  return m?.[1]?.replace(/\\n/g, " ").trim() ?? "";
}
