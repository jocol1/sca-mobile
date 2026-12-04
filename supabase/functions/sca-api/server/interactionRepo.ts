import type { SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";
import { SCA_INTERACTION_KINDS, type ScaContactSource, type ScaInteractionKind } from "../../_shared/sca/vendor/scaStages.ts";
import { fromSca } from "./untyped.ts";

export function isInteractionKind(value: string): value is ScaInteractionKind {
  return (SCA_INTERACTION_KINDS as readonly string[]).includes(value);
}

export async function createInteraction(
  client: SupabaseClient,
  ownerId: string,
  input: {
    source: ScaContactSource;
    sourceRef: string;
    kind: string;
    content?: string | null;
    occurredAt?: string | null;
  },
): Promise<{ id: string }> {
  if (!isInteractionKind(input.kind)) throw new Error("Loại tương tác không hợp lệ");
  const { data, error } = await fromSca(client, "sca_interactions")
    .insert({
      owner_id: ownerId,
      source: input.source,
      source_ref: input.sourceRef,
      kind: input.kind,
      content: input.content ?? null,
      occurred_at: input.occurredAt ?? new Date().toISOString(),
    } as never)
    .select("id, source, source_ref, kind, content, occurred_at")
    .single();
  if (error) throw new Error(error.message);
  return data as { id: string };
}
