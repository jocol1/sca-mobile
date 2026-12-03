import { dossierHeadline, dossierMeta } from "./person";
import type { ScaDossier } from "./types";

/** Issues reported before Source → Smart (parity CRM promoteCheck). */
export type ScaPromoteIssue =
  | "already_smart"
  | "dup"
  | "missing_name"
  | "missing_contact"
  | "bad_format"
  | "same_name_smart";

export type QualityCheck = {
  hasName: boolean;
  hasPhoneOrEmail: boolean;
  hasCompanyOrTitle: boolean;
  formatOk: boolean;
  complete: boolean;
};

const BLOCKING = new Set<ScaPromoteIssue>(["already_smart", "dup", "missing_name"]);

function phoneLooksOk(value: string): boolean {
  const digits = value.replace(/\D/g, "");
  return digits.length >= 8 && digits.length <= 15;
}

function emailLooksOk(value: string): boolean {
  const at = value.indexOf("@");
  return at > 0 && at < value.length - 1 && !value.includes(" ");
}

function normPhone(value: string): string {
  return value.replace(/\D/g, "");
}

function normName(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, " ");
}

export function scoreDossierQuality(dossier: ScaDossier): QualityCheck {
  const meta = dossierMeta(dossier);
  const name = meta.alias || dossier.fields.find((f) => f.key === "full_name")?.value?.trim() || dossier.displayName.trim();
  const phone = meta.phone;
  const email = dossier.fields.find((f) => f.key === "email")?.value?.trim() || "";
  const hasName = name.length > 0;
  const hasPhoneOrEmail = phone.length > 0 || email.length > 0;
  const hasCompanyOrTitle = meta.company.length > 0 || meta.title.length > 0;
  const formatOk = (phone.length === 0 || phoneLooksOk(phone)) && (email.length === 0 || emailLooksOk(email));
  return {
    hasName,
    hasPhoneOrEmail,
    hasCompanyOrTitle,
    formatOk,
    complete: hasName && hasPhoneOrEmail && formatOk,
  };
}

/** Nghi trùng: cùng SĐT (≥8 số) hoặc cùng email với hồ sơ khác. */
export function suspectedDuplicate(candidate: ScaDossier, pool: ScaDossier[]): boolean {
  const meta = dossierMeta(candidate);
  const phone = normPhone(meta.phone);
  const email = (candidate.fields.find((f) => f.key === "email")?.value || "").trim().toLowerCase();
  return pool.some((row) => {
    if (row.id === candidate.id) return false;
    const other = dossierMeta(row);
    const otherPhone = normPhone(other.phone);
    const otherEmail = (row.fields.find((f) => f.key === "email")?.value || "").trim().toLowerCase();
    if (phone.length >= 8 && phone === otherPhone) return true;
    if (email && email === otherEmail) return true;
    return false;
  });
}

export function sameNameSmartExists(candidate: ScaDossier, smartPool: ScaDossier[]): boolean {
  const name = normName(dossierHeadline(candidate));
  if (!name) return false;
  return smartPool.some((row) => row.id !== candidate.id && normName(dossierHeadline(row)) === name);
}

export function promoteIssues(input: {
  quality: QualityCheck;
  alreadySmart: boolean;
  suspectedDup: boolean;
  sameNameSmart: boolean;
}): ScaPromoteIssue[] {
  const issues: ScaPromoteIssue[] = [];
  if (input.alreadySmart) issues.push("already_smart");
  if (input.suspectedDup) issues.push("dup");
  if (!input.quality.hasName) issues.push("missing_name");
  if (!input.quality.hasPhoneOrEmail) issues.push("missing_contact");
  if (!input.quality.formatOk) issues.push("bad_format");
  if (input.sameNameSmart && !input.alreadySmart) issues.push("same_name_smart");
  return issues;
}

export function isBlockingIssue(issue: ScaPromoteIssue): boolean {
  return BLOCKING.has(issue);
}

export function promoteByDefault(issues: ScaPromoteIssue[]): boolean {
  return !issues.some(isBlockingIssue);
}

export function issuesForDossier(
  dossier: ScaDossier,
  all: ScaDossier[],
): ScaPromoteIssue[] {
  const smart = all.filter((row) => row.stage === "smart");
  return promoteIssues({
    quality: scoreDossierQuality(dossier),
    alreadySmart: dossier.stage === "smart",
    suspectedDup: suspectedDuplicate(dossier, all),
    sameNameSmart: sameNameSmartExists(dossier, smart),
  });
}

export const PROMOTE_ISSUE_LABEL: Record<ScaPromoteIssue, string> = {
  already_smart: "Đã là Smart Contact",
  dup: "Nghi trùng (SĐT/email)",
  missing_name: "Thiếu tên",
  missing_contact: "Thiếu SĐT hoặc email",
  bad_format: "SĐT/email sai định dạng",
  same_name_smart: "Trùng tên với Smart khác",
};
