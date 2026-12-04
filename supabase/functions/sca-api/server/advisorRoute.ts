import type { ContentfulStatusCode } from "https://esm.sh/hono@4.6.15/utils/http-status";
import type { SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";
import type { ScaDossier } from "../../_shared/sca/types.ts";
import { getScaDossier } from "./dossierRepo.ts";
import { libraryPromptForDossier } from "./libraryRepo.ts";

export type AdvisorLoad =
  | { dossier: ScaDossier; admin: SupabaseClient; libraryText: string }
  | { error: string; status: ContentfulStatusCode };

/** Shared steps of the AI Quân Sư routes: the caller's dossier plus the admin client the model needs. */
export async function loadDossierForAdvisor(
  supabase: SupabaseClient,
  userId: string,
  dossierId: string,
  admin: SupabaseClient | null,
): Promise<AdvisorLoad> {
  const dossier = await getScaDossier(supabase, userId, dossierId);
  if (!dossier) return { error: "Không tìm thấy hồ sơ này.", status: 404 };
  if (!admin) return { error: "Máy chủ chưa cấu hình được AI.", status: 503 };
  const libraryText = await libraryPromptForDossier(supabase, userId, dossierId);
  return { dossier, admin, libraryText };
}

/** AI not set up → 503, anything else from the model → 502 (same as /dossiers/analyze). */
export function advisorAiStatus(err: unknown): ContentfulStatusCode {
  if (
    err instanceof Error &&
    (err.name === "ScaNotConfiguredError" || err.message.includes("SCA_SECRET_ENC_KEY") || err.message.includes("AI_KEY_SECRET"))
  ) {
    return 503;
  }
  return 502;
}
