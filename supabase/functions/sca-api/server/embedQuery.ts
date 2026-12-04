import type { SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";
import { resolveStageModels } from "../../_shared/ai.ts";
import { rpcSca } from "./untyped.ts";

const DIMS = 1536;

/** One embedding for semantic match. Null when no embedding model is configured or the vector is the wrong size. */
export async function embedQuery(admin: SupabaseClient, text: string): Promise<number[] | null> {
  const query = text.trim().slice(0, 8000);
  if (!query) return null;
  const binding = await resolveStageModels(admin, "embed").catch(() => null);
  const model = binding?.primary;
  if (!model || model.kind !== "openai") return null;
  const url = `${model.baseUrl.replace(/\/$/, "")}/embeddings`;
  const response = await fetch(url, {
    method: "POST",
    headers: { Authorization: `Bearer ${model.apiKey}`, "Content-Type": "application/json" },
    body: JSON.stringify({ model: model.modelKey, input: query }),
  }).catch(() => null);
  if (!response?.ok) return null;
  const json = (await response.json().catch(() => null)) as { data?: Array<{ embedding?: number[] }> } | null;
  const vector = json?.data?.[0]?.embedding;
  if (!Array.isArray(vector) || vector.length !== DIMS) return null;
  return vector;
}

export async function matchContactKeys(
  client: SupabaseClient,
  embedding: number[],
  count = 40,
): Promise<string[]> {
  const { data, error } = await rpcSca(client, "sca_match_contacts", {
    query_embedding: `[${embedding.join(",")}]`,
    match_count: count,
    match_threshold: 0.4,
  });
  if (error) return [];
  const rows = Array.isArray(data) ? data : [];
  return rows
    .map((row) => (row as { source_ref?: unknown }).source_ref)
    .filter((ref): ref is string => typeof ref === "string" && ref.length > 0);
}
