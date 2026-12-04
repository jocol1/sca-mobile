import { scaRequest } from "@/lib/sca/http";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { ScaAdvisorPick, ScaAdvisorPlan, ScaAdvisorPlanBody, ScaAdvisorStep } from "@/lib/sca/core/advisorCounsel";
import type { ScaAdvisorId } from "@/lib/sca/core/advisors";
import { scaErrorText } from "@/lib/sca/i18n/scaText";

type PlansState = { plans: ScaAdvisorPlan[]; available: boolean };

export const scaAdvisorPlansKey = (id: string) => ["sca", "advisorPlans", id] as const;

const EMPTY_NOTES = ["", "", "", "", ""];

async function readJson<T>(response: Response): Promise<T> {
  const body = (await response.json().catch(() => null)) as (T & { error?: string }) | null;
  if (!response.ok || !body) throw new Error(scaErrorText(body?.error, "errorGeneric"));
  return body;
}

const postJson = async <T>(url: string, body: unknown) =>
  readJson<T>(await scaRequest(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }));

const errorText = (error: unknown) => (error instanceof Error ? error.message : null);

/**
 * AI Quân Sư (one advisor) for one dossier: the working draft (advisor, 5 steps, notes, final plan)
 * stays in state until "Lưu phương án"; saved plans are the history list.
 */
export function useScaAdvisor(dossierId: string) {
  const queryClient = useQueryClient();
  const key = scaAdvisorPlansKey(dossierId);
  const [advisorId, setAdvisorId] = useState<ScaAdvisorId>("gia_hu");
  const [steps, setSteps] = useState<ScaAdvisorStep[] | null>(null);
  const [notes, setNotes] = useState<string[]>(EMPTY_NOTES);
  const [plan, setPlan] = useState<ScaAdvisorPlanBody | null>(null);
  const [savedId, setSavedId] = useState<string | null>(null);

  const history = useQuery({
    queryKey: key,
    staleTime: 60_000,
    queryFn: async () => readJson<PlansState>(await scaRequest(`/api/sca/advisor/plans?id=${encodeURIComponent(dossierId)}`)),
  });

  const analyze = useMutation({
    mutationFn: async () => postJson<{ steps: ScaAdvisorStep[] }>("/api/sca/advisor/analyze", { id: dossierId, advisorId }),
    onSuccess: (result) => {
      setSteps(result.steps);
      setPlan(null);
      setSavedId(null);
    },
  });

  const write = useMutation({
    mutationFn: async () =>
      postJson<{ plan: ScaAdvisorPlanBody }>("/api/sca/advisor/plan", { id: dossierId, advisorId, steps: steps ?? [], notes }),
    onSuccess: (result) => {
      setPlan(result.plan);
      setSavedId(null);
    },
  });

  const suggest = useMutation({
    mutationFn: async (goal: string) => postJson<{ picks: ScaAdvisorPick[] }>("/api/sca/advisor/suggest", { id: dossierId, goal }),
  });

  const save = useMutation({
    mutationFn: async () => postJson<{ plan: ScaAdvisorPlan }>("/api/sca/advisor/plans", { id: dossierId, advisorId, steps, notes, plan }),
    onSuccess: (result) => {
      setSavedId(result.plan.id);
      queryClient.setQueryData<PlansState>(key, (current) => ({
        plans: [result.plan, ...(current?.plans ?? [])],
        available: true,
      }));
    },
  });

  const remove = useMutation({
    mutationFn: async (planId: string) =>
      readJson<{ ok: true }>(await scaRequest(`/api/sca/advisor/plans?planId=${encodeURIComponent(planId)}`, { method: "DELETE" })),
    onSuccess: (_result, planId) =>
      queryClient.setQueryData<PlansState>(key, (current) => current && { ...current, plans: current.plans.filter((item) => item.id !== planId) }),
  });

  /** Switching advisor starts a fresh draft; the history stays. */
  function choose(next: ScaAdvisorId) {
    if (next === advisorId) return;
    setAdvisorId(next);
    setSteps(null);
    setNotes(EMPTY_NOTES);
    setPlan(null);
    setSavedId(null);
    analyze.reset();
    write.reset();
    save.reset();
  }

  /** Open a saved plan as the current draft (read again, edit notes, write a new version). */
  function open(saved: ScaAdvisorPlan) {
    setAdvisorId(saved.advisorIds[0]);
    setSteps(saved.steps);
    setNotes(saved.notes);
    setPlan(saved.plan);
    setSavedId(saved.id);
  }

  return {
    advisorId,
    choose,
    steps,
    notes,
    setNote: (index: number, value: string) => {
      setNotes((current) => current.map((note, at) => (at === index ? value : note)));
      setSavedId(null);
    },
    plan,
    saved: savedId != null,
    analyze: () => analyze.mutate(),
    analyzing: analyze.isPending,
    writePlan: () => write.mutate(),
    writing: write.isPending,
    suggest: (goal = "") => suggest.mutate(goal),
    suggesting: suggest.isPending,
    picks: suggest.data?.picks ?? [],
    save: () => save.mutate(),
    saving: save.isPending,
    plans: history.data?.plans ?? [],
    /** False until the sca_advisor_plans migration is pushed. */
    historyAvailable: history.data?.available ?? true,
    open,
    remove: (planId: string) => remove.mutate(planId),
    error: errorText(analyze.error) ?? errorText(write.error) ?? errorText(suggest.error) ?? errorText(save.error) ?? errorText(remove.error),
  };
}

export type ScaAdvisorState = ReturnType<typeof useScaAdvisor>;
