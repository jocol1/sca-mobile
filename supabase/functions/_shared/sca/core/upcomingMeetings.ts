import { dossierIdsOf } from "../vendor/contactMeetings.ts";
import { viDateToIso } from "./historyKind.ts";
import type { ScaStrategyAction } from "./strategyPlan.ts";

/** Events linked to this Smart person whose end is still in the future (or happening now). */
export function upcomingForDossier<T extends { description?: string | null; start_time: string; end_time?: string | null }>(
  events: readonly T[],
  dossierId: string,
  now = new Date(),
): T[] {
  const id = dossierId.toLowerCase();
  const nowMs = now.getTime();
  return events
    .filter((event) => dossierIdsOf(event).some((item) => item.toLowerCase() === id))
    .filter((event) => new Date(event.end_time || event.start_time).getTime() >= nowMs)
    .sort((a, b) => a.start_time.localeCompare(b.start_time));
}

/** Open strategy steps (from Chiến lược) so they also show on Xu hướng → Lịch sắp tới. */
export function upcomingPlanActions(actions: readonly ScaStrategyAction[]): ScaStrategyAction[] {
  return actions
    .filter((item) => item.status !== "done")
    .sort((a, b) => {
      const isoA = viDateToIso(a.date);
      const isoB = viDateToIso(b.date);
      if (!isoA && !isoB) return 0;
      if (!isoA) return 1;
      if (!isoB) return -1;
      return isoA.localeCompare(isoB);
    });
}
