export type ScaUrlPhase = {
  name: string;
  mode?: string;
  dossierId?: string;
  dossier?: { id: string };
};

export type ScaUrlSync =
  | { type: "none" }
  | { type: "writePerson"; id: string }
  | { type: "startManual" }
  | { type: "open"; id: string }
  | { type: "list" };

/** URL is source of truth. Never write ?id= just because a dossier is open. */
export function scaUrlSync(input: {
  isNew: boolean;
  personId: string | null;
  phase: ScaUrlPhase;
}): ScaUrlSync {
  if (input.isNew) {
    if (input.phase.name === "saved" && input.phase.dossier) {
      return { type: "writePerson", id: input.phase.dossier.id };
    }
    if (input.phase.name === "review" && input.phase.mode === "manual" && !input.phase.dossierId) {
      return { type: "none" };
    }
    return { type: "startManual" };
  }
  if (input.personId) {
    if (input.phase.name === "review" && input.phase.dossierId === input.personId) return { type: "none" };
    if (input.phase.name === "saved" && input.phase.dossier?.id === input.personId) return { type: "none" };
    return { type: "open", id: input.personId };
  }
  if (input.phase.name === "list") return { type: "none" };
  return { type: "list" };
}
