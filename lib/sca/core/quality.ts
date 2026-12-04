export const SCA_DATA_STATUSES = [
  "unprocessed",
  "valid",
  "needs_data",
  "suspected_dup",
  "merged",
  "discarded",
] as const;

export const SCA_STRATEGY_STATUSES = ["source", "smart_active", "smart_archived"] as const;

export type ScaDataStatus = (typeof SCA_DATA_STATUSES)[number];
export type ScaStrategyStatus = (typeof SCA_STRATEGY_STATUSES)[number];

export type QualityInput = {
  full_name?: string | null;
  nickname?: string | null;
  phone?: string | null;
  email?: string | null;
  company?: string | null;
  job_title?: string | null;
  source_kind?: string | null;
  updated_at?: string | null;
  archived_at?: string | null;
};

export type QualityCheck = {
  hasName: boolean;
  hasPhoneOrEmail: boolean;
  hasCompanyOrTitle: boolean;
  formatOk: boolean;
  hasSourceAndDate: boolean;
  complete: boolean;
};

function text(value: string | null | undefined): string {
  return value?.trim() ?? "";
}

function phoneLooksOk(value: string): boolean {
  const digits = value.replace(/\D/g, "");
  return digits.length >= 8 && digits.length <= 15;
}

function emailLooksOk(value: string): boolean {
  const at = value.indexOf("@");
  return at > 0 && at < value.length - 1 && !value.includes(" ");
}

export function scoreDirectoryQuality(row: QualityInput): QualityCheck {
  const name = text(row.nickname) || text(row.full_name);
  const phone = text(row.phone);
  const email = text(row.email);
  const hasName = name.length > 0;
  const hasPhoneOrEmail = phone.length > 0 || email.length > 0;
  const hasCompanyOrTitle = text(row.company).length > 0 || text(row.job_title).length > 0;
  const formatOk = (phone.length === 0 || phoneLooksOk(phone)) && (email.length === 0 || emailLooksOk(email));
  const hasSourceAndDate = text(row.source_kind).length > 0 && text(row.updated_at).length > 0;
  return {
    hasName,
    hasPhoneOrEmail,
    hasCompanyOrTitle,
    formatOk,
    hasSourceAndDate,
    complete: hasName && hasPhoneOrEmail && formatOk,
  };
}

export function deriveDataStatus(input: {
  quality: QualityCheck;
  archived?: boolean;
  suspectedDup?: boolean;
  merged?: boolean;
}): ScaDataStatus {
  if (input.archived) return "discarded";
  if (input.merged) return "merged";
  if (input.suspectedDup) return "suspected_dup";
  if (input.quality.complete) return "valid";
  if (input.quality.hasName || input.quality.hasPhoneOrEmail || input.quality.hasCompanyOrTitle) return "needs_data";
  return "unprocessed";
}

/** Chip "AI gợi ý" = đủ dữ liệu để lọc, chưa Smart, không phải điểm giá trị người. */
export function isQualitySuggested(input: {
  quality: QualityCheck;
  strategy: ScaStrategyStatus;
  suspectedDup?: boolean;
  archived?: boolean;
}): boolean {
  return input.quality.complete && input.strategy !== "smart_active" && !input.suspectedDup && !input.archived;
}
