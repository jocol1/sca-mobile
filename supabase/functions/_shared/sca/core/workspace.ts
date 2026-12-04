import { isQualitySuggested, type QualityCheck, type ScaStrategyStatus } from "./quality.ts";

export const SCA_PROMOTE_MAX = 50;
export const SCA_PROMOTE_BULK_HINT = 20;

export const SCA_WORKSPACE_CHIPS = ["all", "unselected", "suggested", "smart"] as const;
export type ScaWorkspaceChip = (typeof SCA_WORKSPACE_CHIPS)[number];

export type WorkspaceFlags = {
  strategy: ScaStrategyStatus;
  quality: QualityCheck;
  suspectedDup: boolean;
  archived: boolean;
};

export function workspaceFlagsSuggested(flags: WorkspaceFlags): boolean {
  return isQualitySuggested({
    quality: flags.quality,
    strategy: flags.strategy,
    suspectedDup: flags.suspectedDup,
    archived: flags.archived,
  });
}

export function rowMatchesWorkspaceChip(chip: ScaWorkspaceChip, flags: WorkspaceFlags): boolean {
  if (chip === "all") return true;
  if (chip === "unselected") return flags.strategy !== "smart_active";
  if (chip === "suggested") return workspaceFlagsSuggested(flags);
  return flags.strategy === "smart_active";
}

export type PromoteDecision = "create" | "reactivate" | "reuse" | "need_identity" | "pending_dup" | "not_found";

export function evaluatePromoteRow(input: {
  hasRow: boolean;
  hasIdentity: boolean;
  pendingDup: boolean;
  strategy: ScaStrategyStatus | null;
  hasDossier: boolean;
}): PromoteDecision {
  if (input.strategy === "smart_active" && input.hasDossier) return "reuse";
  if (input.hasDossier) return "reactivate";
  if (!input.hasRow) return "not_found";
  if (!input.hasIdentity) return "need_identity";
  if (input.pendingDup) return "pending_dup";
  return "create";
}
