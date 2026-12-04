import type { SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";
import { z } from "npm:zod@4.4.3";
import {
  readAdvisorNotes,
  readAdvisorPlanBody,
  readAdvisorSteps,
  type ScaAdvisorPlan,
  type ScaAdvisorPlanBody,
  type ScaAdvisorPlanMode,
  type ScaAdvisorStep,
} from "../../_shared/sca/core/advisorCounsel.ts";
import { isAdvisorId, type ScaAdvisorId } from "../../_shared/sca/core/advisors.ts";
import { isMissingScaSchema } from "./schemaError.ts";

/** Saved "bản tham mưu" of the AI Quân Sư tab (table sca_advisor_plans, owner-only RLS). */

const COLUMNS = "id, dossier_id, mode, advisor_ids, steps, notes, plan, created_at";
const HISTORY_LIMIT = 30;
const MISSING_TABLE = "Chưa có bảng lưu tham mưu. Chạy migration sca_advisor_plans rồi thử lại.";

type PlanRow = {
  id: string;
  dossier_id: string;
  mode: string;
  advisor_ids: string[] | null;
  steps: unknown;
  notes: unknown;
  plan: unknown;
  created_at: string;
};

function mapRow(row: PlanRow): ScaAdvisorPlan | null {
  const advisorIds = (row.advisor_ids ?? []).filter(isAdvisorId);
  const plan = readAdvisorPlanBody(row.plan);
  if (advisorIds.length === 0 || !plan) return null;
  return {
    id: row.id,
    dossierId: row.dossier_id,
    mode: row.mode === "council" ? "council" : "single",
    advisorIds,
    steps: readAdvisorSteps(row.steps),
    notes: readAdvisorNotes(row.notes),
    plan,
    createdAt: row.created_at,
  };
}

function planError(error: { code?: string } | null, fallback: string): Error {
  return new Error(isMissingScaSchema(error) ? MISSING_TABLE : fallback);
}

export function parsePlanId(value: unknown): string {
  const parsed = z.string().uuid().safeParse(value);
  if (!parsed.success) throw new Error("Bản tham mưu chưa hợp lệ.");
  return parsed.data;
}

/** Newest first; `available: false` while the table is not migrated yet. */
export async function listAdvisorPlans(
  client: SupabaseClient,
  ownerId: string,
  dossierId: string,
): Promise<{ plans: ScaAdvisorPlan[]; available: boolean }> {
  const { data, error } = await client
    .from("sca_advisor_plans")
    .select(COLUMNS)
    .eq("owner_id", ownerId)
    .eq("dossier_id", dossierId)
    .order("created_at", { ascending: false })
    .limit(HISTORY_LIMIT);
  if (error && isMissingScaSchema(error)) return { plans: [], available: false };
  if (error) throw planError(error, "Không tải được lịch sử tham mưu.");
  const plans = ((data ?? []) as PlanRow[]).map(mapRow).filter((plan): plan is ScaAdvisorPlan => plan != null);
  return { plans, available: true };
}

export async function saveAdvisorPlan(
  client: SupabaseClient,
  ownerId: string,
  input: {
    dossierId: string;
    mode?: ScaAdvisorPlanMode;
    advisorIds: ScaAdvisorId[];
    steps: ScaAdvisorStep[];
    notes: string[];
    plan: ScaAdvisorPlanBody;
  },
): Promise<ScaAdvisorPlan> {
  const { data, error } = await client
    .from("sca_advisor_plans")
    .insert({
      owner_id: ownerId,
      dossier_id: input.dossierId,
      mode: input.mode === "council" ? "council" : "single",
      advisor_ids: input.advisorIds,
      steps: input.steps,
      notes: input.notes,
      plan: input.plan,
    })
    .select(COLUMNS)
    .single();
  if (error) throw planError(error, "Không lưu được bản tham mưu.");
  const saved = mapRow(data as PlanRow);
  if (!saved) throw new Error("Không lưu được bản tham mưu.");
  return saved;
}

export async function deleteAdvisorPlan(client: SupabaseClient, ownerId: string, id: string): Promise<void> {
  const { error } = await client.from("sca_advisor_plans").delete().eq("id", id).eq("owner_id", ownerId);
  if (error) throw planError(error, "Không xoá được bản tham mưu.");
}
