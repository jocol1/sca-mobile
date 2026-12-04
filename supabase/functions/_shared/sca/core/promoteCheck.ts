import type { QualityCheck } from "./quality.ts";

/** What step 2 ("Kiểm tra dữ liệu") reports for one contact before it becomes Smart. */
export type ScaPromoteIssue = "already_smart" | "dup" | "missing_name" | "missing_contact" | "bad_format" | "same_name_smart";

/** These stop a contact from converting (the server refuses them or there is nothing to do). */
const BLOCKING = new Set<ScaPromoteIssue>(["already_smart", "dup", "missing_name"]);

export function promoteIssues(input: {
  quality: QualityCheck;
  alreadySmart: boolean;
  suspectedDup: boolean;
  /** A Smart dossier already carries this name but is not linked to this contact. */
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

/** Ticked for step 3 unless something blocks it; warnings alone keep it ticked. */
export function promoteByDefault(issues: ScaPromoteIssue[]): boolean {
  return !issues.some(isBlockingIssue);
}
