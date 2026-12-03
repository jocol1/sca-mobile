import { supabase } from "./supabase";
import { extractFields, saveDossier } from "./api";
import { fieldsFromValues, hasRequiredIdentity } from "./person";
import type { ScaDossier, ScaDraftField, ScaSavedField } from "./types";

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
    .select("id, title, body, updated_at")
    .order("updated_at", { ascending: false });
  if (error) throw new Error("Không tải được ghi chú.");
  return (data ?? []).map((row) => ({
    id: row.id as string,
    title: String(row.title ?? ""),
    body: String(row.body ?? ""),
    updatedAt: String(row.updated_at),
  }));
}

export async function saveNote(input: { id?: string; title: string; body: string }): Promise<ScaNote> {
  const userId = await ownerId();
  const payload = {
    owner_id: userId,
    title: input.title.trim() || "Ghi chú",
    body: input.body.trim(),
  };
  const query = input.id
    ? supabase.from("sca_notes").update(payload).eq("id", input.id)
    : supabase.from("sca_notes").insert(payload);
  const { data, error } = await query.select("id, title, body, updated_at").single();
  if (error || !data) throw new Error("Không lưu được ghi chú.");
  return {
    id: data.id as string,
    title: String(data.title ?? ""),
    body: String(data.body ?? ""),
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

export async function syncGoogleContacts(accountId: string): Promise<number> {
  const { data: acc, error } = await supabase
    .from("sca_google_accounts")
    .select("access_token, refresh_token, email")
    .eq("id", accountId)
    .maybeSingle();
  if (error || !acc?.access_token) throw new Error("Không có token Google.");

  let token = String(acc.access_token);
  const people = await fetchGoogleConnections(token);
  if (people === "unauthorized" && acc.refresh_token) {
    token = await refreshGoogleAccessToken(String(acc.refresh_token));
    await supabase.from("sca_google_accounts").update({ access_token: token }).eq("id", accountId);
    const again = await fetchGoogleConnections(token);
    if (again === "unauthorized") throw new Error("Google hết hạn — kết nối lại.");
    return importGooglePeople(again, String(acc.email || "google"));
  }
  if (people === "unauthorized") throw new Error("Google hết hạn — kết nối lại.");
  return importGooglePeople(people, String(acc.email || "google"));
}

type GooglePerson = {
  names?: { displayName?: string; givenName?: string }[];
  emailAddresses?: { value?: string }[];
  phoneNumbers?: { value?: string }[];
  organizations?: { name?: string; title?: string }[];
};

async function fetchGoogleConnections(accessToken: string): Promise<GooglePerson[] | "unauthorized"> {
  const url =
    "https://people.googleapis.com/v1/people/me/connections?personFields=names,emailAddresses,phoneNumbers,organizations&pageSize=200";
  const res = await fetch(url, { headers: { Authorization: `Bearer ${accessToken}` } });
  if (res.status === 401) return "unauthorized";
  const body = await res.json();
  if (!res.ok) throw new Error(body?.error?.message || `Google People lỗi ${res.status}`);
  return Array.isArray(body.connections) ? (body.connections as GooglePerson[]) : [];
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

async function importGooglePeople(people: GooglePerson[], accountEmail: string): Promise<number> {
  let imported = 0;
  for (const person of people) {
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
    if (!hasRequiredIdentity(fields)) continue;
    const sourceText = [`Google:${accountEmail}`, fullName, phone, email, company].filter(Boolean).join("\n").slice(0, 8000);
    await saveDossier({ sourceText, fields, stage: "source" });
    imported += 1;
  }
  return imported;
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

async function importCsv(text: string): Promise<number> {
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  if (lines.length < 2) throw new Error("CSV cần header + ít nhất 1 dòng.");
  const header = splitCsvLine(lines[0]).map((h) => h.toLowerCase());
  const idx = (names: string[]) => header.findIndex((h) => names.includes(h));
  const iName = idx(["name", "full_name", "ten", "họ tên", "ho ten"]);
  const iPhone = idx(["phone", "mobile", "sdt", "điện thoại", "dien thoai"]);
  const iEmail = idx(["email", "mail"]);
  const iCompany = idx(["company", "cong ty", "công ty", "org"]);
  const iTitle = idx(["title", "chuc vu", "chức vụ"]);
  let imported = 0;
  for (const line of lines.slice(1)) {
    const cols = splitCsvLine(line);
    const values = {
      full_name: iName >= 0 ? cols[iName] : cols[0],
      phone: iPhone >= 0 ? cols[iPhone] : "",
      email: iEmail >= 0 ? cols[iEmail] : "",
      company: iCompany >= 0 ? cols[iCompany] : "",
      title: iTitle >= 0 ? cols[iTitle] : "",
    };
    const fields = fieldsFromValues(values);
    if (!hasRequiredIdentity(fields)) continue;
    await saveDossier({
      sourceText: Object.values(values).filter(Boolean).join(" | ").slice(0, 8000) || values.full_name,
      fields,
      stage: "source",
    });
    imported += 1;
  }
  return imported;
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

function splitCsvLine(line: string): string[] {
  const out: string[] = [];
  let cur = "";
  let q = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      q = !q;
      continue;
    }
    if (ch === "," && !q) {
      out.push(cur.trim());
      cur = "";
      continue;
    }
    cur += ch;
  }
  out.push(cur.trim());
  return out;
}
