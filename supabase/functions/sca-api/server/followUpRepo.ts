import type { SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";
import { SCA_FOLLOW_UP_STATUSES, type ScaContactSource, type ScaFollowUpStatus } from "../../_shared/sca/vendor/scaStages.ts";
import { fromSca } from "./untyped.ts";

export type ScaFollowUp = {
  id: string;
  source: string;
  source_ref: string;
  due_at: string;
  note: string | null;
  status: string;
  full_name?: string | null;
};

export async function listFollowUps(
  client: SupabaseClient,
  opts?: { status?: ScaFollowUpStatus; source?: ScaContactSource; sourceRef?: string },
): Promise<ScaFollowUp[]> {
  let query = fromSca(client, "sca_follow_ups")
    .select("id, source, source_ref, due_at, note, status")
    .order("due_at", { ascending: true })
    .limit(200);
  if (opts?.status && (SCA_FOLLOW_UP_STATUSES as readonly string[]).includes(opts.status)) query = query.eq("status", opts.status);
  if (opts?.source) query = query.eq("source", opts.source);
  if (opts?.sourceRef) query = query.eq("source_ref", opts.sourceRef);
  const { data, error } = await query;
  if (error) throw new Error(error.message);
  return (Array.isArray(data) ? data : []) as ScaFollowUp[];
}

export async function createFollowUp(
  client: SupabaseClient,
  ownerId: string,
  input: { source: ScaContactSource; sourceRef: string; dueAt: string; note?: string | null },
): Promise<ScaFollowUp> {
  const { data, error } = await fromSca(client, "sca_follow_ups")
    .insert({
      owner_id: ownerId,
      source: input.source,
      source_ref: input.sourceRef,
      due_at: input.dueAt.slice(0, 10),
      note: input.note ?? null,
      status: "pending",
    } as never)
    .select("id, source, source_ref, due_at, note, status")
    .single();
  if (error) throw new Error(error.message);
  return data as ScaFollowUp;
}

export async function patchFollowUp(
  client: SupabaseClient,
  ownerId: string,
  id: string,
  patch: { status?: string; dueAt?: string; note?: string | null },
): Promise<void> {
  const payload: Record<string, unknown> = { updated_at: new Date().toISOString() };
  if (patch.status) {
    if (!(SCA_FOLLOW_UP_STATUSES as readonly string[]).includes(patch.status)) throw new Error("Trạng thái follow-up không hợp lệ");
    payload.status = patch.status;
  }
  if (patch.dueAt) payload.due_at = patch.dueAt.slice(0, 10);
  if (patch.note !== undefined) payload.note = patch.note;
  const { error } = await fromSca(client, "sca_follow_ups").update(payload as never).eq("id", id).eq("owner_id", ownerId);
  if (error) throw new Error(error.message);
}
