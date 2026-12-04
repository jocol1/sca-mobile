import { SCA_VALUE_MAX } from "../constants.ts";
import type { ScaSavedField } from "../types.ts";

/** Sector chips on the quick "Thêm Contact" form (multi-select). */
export const SCA_QUICK_SECTORS = [
  "Bất động sản",
  "Đầu tư",
  "Tài chính",
  "Ngân hàng",
  "Xây dựng",
  "Pháp lý",
  "Công nghệ",
  "Thương mại",
  "Dịch vụ",
  "Khác",
] as const;

/** Where a new person is saved: Contact Source, Smart Contact, or both (one contact, shown in both). */
export type ScaQuickTarget = "source" | "smart" | "both";

export const quickAddInSource = (target: ScaQuickTarget) => target !== "smart";
export const quickAddInSmart = (target: ScaQuickTarget) => target !== "source";

/** Tick or untick one place; at least one stays ticked, since a person must be saved somewhere. */
export function toggleQuickTarget(target: ScaQuickTarget, place: "source" | "smart"): ScaQuickTarget {
  const source = place === "source" ? !quickAddInSource(target) : quickAddInSource(target);
  const smart = place === "smart" ? !quickAddInSmart(target) : quickAddInSmart(target);
  if (!source && !smart) return target;
  return source && smart ? "both" : source ? "source" : "smart";
}

export type ScaQuickAddForm = {
  fullName: string;
  phone: string;
  company: string;
  introducer: string;
  sectors: string[];
  target: ScaQuickTarget;
  /** "Thông tin mở rộng" */
  alias: string;
  title: string;
  email: string;
  city: string;
  note: string;
};

export function blankQuickAdd(target: ScaQuickTarget = "source"): ScaQuickAddForm {
  return { fullName: "", phone: "", company: "", introducer: "", sectors: [], target, alias: "", title: "", email: "", city: "", note: "" };
}

const clean = (value: string) => value.trim().replace(/\s+/g, " ");

/** Bí danh hoặc họ tên — one of the two is enough, as for every SCA person. */
export function quickAddHasIdentity(form: Pick<ScaQuickAddForm, "fullName" | "alias">): boolean {
  return Boolean(clean(form.fullName) || clean(form.alias));
}

export function quickAddError(form: ScaQuickAddForm): string | null {
  if (!quickAddHasIdentity(form)) return "Nhập bí danh hoặc họ tên.";
  if (form.email.trim() && !/^[^\s@]+@[^\s@]+$/.test(form.email.trim())) return "Email chưa đúng.";
  return null;
}

/**
 * Contact Sources row (POST /api/smart-contact-ai/contacts). Sources have no introducer column, so it goes in notes.
 * Sources need a name, so an alias-only person is saved under the alias.
 */
export function quickAddToSource(form: ScaQuickAddForm) {
  const notes = [form.introducer.trim() ? `Người giới thiệu: ${clean(form.introducer)}` : "", form.note.trim()]
    .filter(Boolean)
    .join("\n");
  return {
    full_name: clean(form.fullName) || clean(form.alias),
    nickname: clean(form.alias) || null,
    phone: clean(form.phone) || null,
    company: clean(form.company) || null,
    job_title: clean(form.title) || null,
    email: form.email.trim() || null,
    city: clean(form.city) || null,
    sectors: form.sectors.length > 0 ? form.sectors : null,
    notes: notes || null,
  };
}

/** SCA dossier (POST /api/sca/dossiers): one fact per filled field, plus a readable source note. */
export function quickAddToSmart(form: ScaQuickAddForm): { sourceText: string; fields: ScaSavedField[] } {
  const note = [form.email.trim() ? `Email: ${form.email.trim()}` : "", form.city.trim() ? `Thành phố: ${clean(form.city)}` : "", form.note.trim()]
    .filter(Boolean)
    .join("\n");
  const pairs: [ScaSavedField["key"], string][] = [
    ["full_name", clean(form.fullName)],
    ["alias", clean(form.alias)],
    ["phone", clean(form.phone)],
    ["company", clean(form.company)],
    ["title", clean(form.title)],
    ["sector", form.sectors.join(", ")],
    ["introducer", clean(form.introducer)],
    ["personal_note", note],
  ];
  const fields = pairs
    .filter(([, value]) => value)
    .map(([key, value]) => ({ key, value: value.slice(0, SCA_VALUE_MAX), kind: "fact" as const, excerpt: "" }));
  const sourceText = ["Thêm nhanh", ...fields.map((field) => `${field.key}: ${field.value}`)].join("\n");
  return { sourceText, fields };
}

/** One line of "Nhập Contact thủ công": name, company, and where to save (either or both). */
export type ScaBatchRow = { id: string; fullName: string; company: string; source: boolean; smart: boolean };

export const SCA_BATCH_MAX = 30;

export function blankBatchRow(id: string): ScaBatchRow {
  return { id, fullName: "", company: "", source: true, smart: false };
}

/** Rows with nothing typed are ignored; a row with a company but no name is an error. */
export function batchRowsToSave(rows: ScaBatchRow[]): { rows: ScaBatchRow[]; error: string | null } {
  const typed = rows.filter((row) => row.fullName.trim() || row.company.trim());
  if (typed.length === 0) return { rows: [], error: "Nhập ít nhất một người." };
  const unnamed = typed.findIndex((row) => !row.fullName.trim());
  if (unnamed >= 0) return { rows: [], error: `Contact ${rows.indexOf(typed[unnamed]) + 1} chưa có họ tên.` };
  const nowhere = typed.findIndex((row) => !row.source && !row.smart);
  if (nowhere >= 0) return { rows: [], error: `Contact ${rows.indexOf(typed[nowhere]) + 1} chưa chọn lưu vào đâu.` };
  return { rows: typed, error: null };
}

/** "Sẽ lưu: 3 Source và 2 Smart Contact". */
export function batchCounts(rows: ScaBatchRow[]): { source: number; smart: number } {
  const named = rows.filter((row) => row.fullName.trim());
  return { source: named.filter((row) => row.source).length, smart: named.filter((row) => row.smart).length };
}

/**
 * Source rows are created in Contact Sources; rows ticked for both are then promoted from that
 * Source contact so Smart stays linked to it (no duplicate); Smart-only rows become dossiers directly.
 */
export function batchPlan(rows: ScaBatchRow[]) {
  const asForm = (row: ScaBatchRow): ScaQuickAddForm => ({ ...blankQuickAdd(), fullName: row.fullName, company: row.company });
  return {
    toSource: rows.filter((row) => row.source).map((row) => ({ id: row.id, body: quickAddToSource(asForm(row)), promote: row.smart })),
    smartOnly: rows.filter((row) => row.smart && !row.source).map((row) => ({ id: row.id, body: quickAddToSmart(asForm(row)) })),
  };
}
