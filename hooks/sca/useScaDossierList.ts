import { scaRequest } from "@/lib/sca/http";
import { useQuery } from "@tanstack/react-query";
import { sortDossiers } from "@/lib/sca/core/person";
import type { ScaDossier } from "@/lib/sca/types";
import { scaErrorText } from "@/lib/sca/i18n/scaText";

export const SCA_DOSSIERS_KEY = ["sca", "dossiers"] as const;

export function scaPersonHref(id?: string): string {
  return id ? `/sca?id=${encodeURIComponent(id)}` : "/sca";
}

export function scaNewPersonHref(): string {
  return "/sca?new=1";
}

async function fetchScaDossiers(): Promise<ScaDossier[]> {
  const response = await scaRequest("/api/sca/dossiers");
  const body = (await response.json().catch(() => null)) as { dossiers?: ScaDossier[]; error?: string } | null;
  if (!response.ok) throw new Error(scaErrorText(body?.error, "errorGeneric"));
  return sortDossiers(body?.dossiers ?? []);
}

export function useScaDossierList() {
  return useQuery({
    queryKey: SCA_DOSSIERS_KEY,
    queryFn: fetchScaDossiers,
  });
}
