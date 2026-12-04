import { scaRequest } from "@/lib/sca/http";
import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { ScaAdvisorPlan, ScaAdvisorPlanBody, ScaCouncilAnalysis } from "@/lib/sca/core/advisorCounsel";
import type { ScaAdvisorId } from "@/lib/sca/core/advisors";
import { scaAdvisorPlansKey } from "./useScaAdvisor";
import { scaErrorText } from "@/lib/sca/i18n/scaText";

const DEFAULT_IDS: ScaAdvisorId[] = ["gia_hu", "ton_quyen"];

type PlansState = { plans: ScaAdvisorPlan[]; available: boolean };

async function readJson<T>(response: Response): Promise<T> {
  const body = (await response.json().catch(() => null)) as (T & { error?: string }) | null;
  if (!response.ok || !body) throw new Error(scaErrorText(body?.error, "errorGeneric"));
  return body;
}

const postJson = async <T>(url: string, body: unknown) =>
  readJson<T>(await scaRequest(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }));

/**
 * Hội đồng Quân Sư for one dossier: 2–3 advisors, their 5-step analyses, one combined plan.
 * Saved rows use mode "council" on the same sca_advisor_plans table.
 */
export function useScaCouncil(dossierId: string) {
  const queryClient = useQueryClient();
  const key = scaAdvisorPlansKey(dossierId);
  const [ids, setIds] = useState<ScaAdvisorId[]>(DEFAULT_IDS);
  const [analyses, setAnalyses] = useState<ScaCouncilAnalysis[] | null>(null);
  const [plan, setPlan] = useState<ScaAdvisorPlanBody | null>(null);
  const [savedId, setSavedId] = useState<string | null>(null);

  const analyze = useMutation({
    mutationFn: async () => postJson<{ analyses: ScaCouncilAnalysis[] }>("/api/sca/advisor/council", { id: dossierId, advisorIds: ids }),
    onSuccess: (result) => {
      setAnalyses(result.analyses);
      setPlan(null);
      setSavedId(null);
    },
  });

  const write = useMutation({
    mutationFn: async () =>
      postJson<{ plan: ScaAdvisorPlanBody }>("/api/sca/advisor/council/plan", { id: dossierId, advisorIds: ids, analyses }),
    onSuccess: (result) => {
      setPlan(result.plan);
      setSavedId(null);
    },
  });

  const save = useMutation({
    mutationFn: async () =>
      postJson<{ plan: ScaAdvisorPlan }>("/api/sca/advisor/plans", {
        id: dossierId,
        mode: "council",
        advisorIds: ids,
        steps: analyses?.[0]?.steps ?? [],
        notes: [],
        plan,
      }),
    onSuccess: (result) => {
      setSavedId(result.plan.id);
      queryClient.setQueryData<PlansState>(key, (current) => ({
        plans: [result.plan, ...(current?.plans ?? [])],
        available: true,
      }));
    },
  });

  function toggle(id: ScaAdvisorId) {
    setIds((current) => {
      if (current.includes(id)) return current.filter((item) => item !== id);
      if (current.length >= 3) return current;
      return [...current, id];
    });
    setAnalyses(null);
    setPlan(null);
    setSavedId(null);
    analyze.reset();
    write.reset();
    save.reset();
  }

  function apply(saved: ScaAdvisorPlan) {
    const next = saved.advisorIds.slice(0, 3);
    if (next.length < 2) return;
    setIds(next);
    setAnalyses(null);
    setPlan(saved.plan);
    setSavedId(saved.id);
  }

  const err = analyze.error ?? write.error ?? save.error;
  return {
    ids,
    toggle,
    analyses,
    plan,
    saved: savedId != null,
    analyze: () => analyze.mutate(),
    analyzing: analyze.isPending,
    writePlan: () => write.mutate(),
    writing: write.isPending,
    save: () => save.mutate(),
    saving: save.isPending,
    apply,
    error: err instanceof Error ? err.message : null,
  };
}
