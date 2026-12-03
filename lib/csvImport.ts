export type ImportFieldKey = "full_name" | "phone" | "email" | "company" | "title" | "skip";

export type CsvPreview = {
  headers: string[];
  rows: string[][];
  suggested: Record<Exclude<ImportFieldKey, "skip">, number>;
};

export const IMPORT_FIELD_LABELS: Record<Exclude<ImportFieldKey, "skip">, string> = {
  full_name: "Họ tên",
  phone: "SĐT",
  email: "Email",
  company: "Công ty",
  title: "Chức vụ",
};

function suggestColumn(header: string[], names: string[]): number {
  return header.findIndex((h) => names.includes(h.toLowerCase()));
}

export function splitCsvLine(line: string): string[] {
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

export function parseCsvPreview(text: string): CsvPreview {
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  if (lines.length < 2) throw new Error("CSV cần header + ít nhất 1 dòng.");
  const headers = splitCsvLine(lines[0]);
  const headerLower = headers.map((h) => h.toLowerCase());
  const rows = lines.slice(1, 6).map(splitCsvLine);
  return {
    headers,
    rows,
    suggested: {
      full_name: (() => {
        const i = suggestColumn(headerLower, ["name", "full_name", "ten", "họ tên", "ho ten"]);
        return i >= 0 ? i : 0;
      })(),
      phone: suggestColumn(headerLower, ["phone", "mobile", "sdt", "sđt", "điện thoại", "dien thoai"]),
      email: suggestColumn(headerLower, ["email", "mail"]),
      company: suggestColumn(headerLower, ["company", "cong ty", "công ty", "org"]),
      title: suggestColumn(headerLower, ["title", "chuc vu", "chức vụ"]),
    },
  };
}
