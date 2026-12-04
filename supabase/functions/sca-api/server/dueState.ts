import type { ScaFollowUpStatus } from "../../_shared/sca/vendor/scaStages.ts";
import { localYmd, monthEndYmd } from "./ymd.ts";

export type FollowUpDueState = "overdue" | "today" | "upcoming" | "done";

function ymd(d: Date): string {
  return d.toISOString().slice(0, 10);
}

export function followUpDueState(
  dueAt: string,
  status: ScaFollowUpStatus | string,
  now = new Date(),
): FollowUpDueState {
  if (status !== "pending") return "done";
  const due = dueAt.slice(0, 10);
  const today = ymd(now);
  if (due < today) return "overdue";
  if (due === today) return "today";
  return "upcoming";
}

/** Pending due today through the end of this month — not overdue. */
export function followUpInMonthWindow(
  dueAt: string,
  status: ScaFollowUpStatus | string,
  now = new Date(),
): boolean {
  if (status !== "pending") return false;
  const due = dueAt.slice(0, 10);
  const today = localYmd(now);
  return due >= today && due <= monthEndYmd(now);
}

export function isFollowUpToday(
  dueAt: string,
  status: ScaFollowUpStatus | string,
  now = new Date(),
): boolean {
  return status === "pending" && dueAt.slice(0, 10) === localYmd(now);
}
