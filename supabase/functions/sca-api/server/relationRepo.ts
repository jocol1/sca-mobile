import type { SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";
import type { ScaContactSource } from "../../_shared/sca/vendor/scaStages.ts";
import { fromSca } from "./untyped.ts";

export type ScaRelation = {
  id: string;
  from_source: string;
  from_ref: string;
  to_source: string;
  to_ref: string;
  relation_type: string;
  notes: string | null;
  event_context: string | null;
  created_at: string;
};

export async function listRelations(
  client: SupabaseClient,
  source?: ScaContactSource,
  sourceRef?: string,
): Promise<ScaRelation[]> {
  let query = fromSca(client, "sca_contact_relations")
    .select("id, from_source, from_ref, to_source, to_ref, relation_type, notes, event_context, created_at")
    .order("created_at", { ascending: false })
    .limit(200);
  if (source && sourceRef) {
    query = query.or(
      `and(from_source.eq.${source},from_ref.eq.${sourceRef}),and(to_source.eq.${source},to_ref.eq.${sourceRef})`,
    );
  }
  const { data, error } = await query;
  if (error) throw new Error(error.message);
  return (Array.isArray(data) ? data : []) as ScaRelation[];
}
