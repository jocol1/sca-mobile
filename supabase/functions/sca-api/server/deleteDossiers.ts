import type { SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";
import { splitSourceKey } from "../../_shared/sca/core/fromDirectory.ts";
import { listScaDossiers, parseDossierId } from "./dossierRepo.ts";
import { listSmartProfiles, upsertSmartProfile } from "./smartProfileRepo.ts";

export const SCA_DELETE_MAX = 40;

/** A unique list of ids, capped so a mis-click cannot empty the whole Smart list. */
export function parseDeleteIds(body: unknown): string[] {
  const raw = body && typeof body === "object" && Array.isArray((body as { ids?: unknown }).ids) ? (body as { ids: unknown[] }).ids : [];
  const ids = [...new Set(raw.map((item) => parseDossierId(item)))].slice(0, SCA_DELETE_MAX);
  if (!ids.length) throw new Error("Chưa chọn hồ sơ.");
  return ids;
}

/**
 * Delete Smart Contacts for good: the dossier goes, with its library documents, notes on network people and advisor plans
 * (they follow the dossier). A contact that came from Contact Sources is handed back to them as a plain source, so the raw
 * contact is not lost with it. Only the owner's own rows are touched.
 */
export async function deleteDossiers(client: SupabaseClient, ownerId: string, ids: string[]): Promise<number> {
  const dossiers = await listScaDossiers(client, ownerId, { includeArchived: true });
  const mine = new Map(dossiers.map((dossier) => [dossier.id, dossier]));
  const profiles = await listSmartProfiles(client, ownerId);
  let deleted = 0;
  for (const id of ids) {
    const dossier = mine.get(id);
    if (!dossier) continue;
    const profile = profiles.find((item) => item.dossier_id === id);
    const split = profile ? { source: profile.source, source_ref: profile.source_ref } : dossier.sourceKey ? splitSourceKey(dossier.sourceKey) : null;
    // Hand the source back first: the profile row only loses its link when the dossier is deleted.
    if (split) {
      await upsertSmartProfile(client, ownerId, {
        source: split.source,
        source_ref: split.source_ref,
        status: "source",
        data_status: profile?.data_status ?? "valid",
        dossier_id: null,
        assigned_to: profile?.assigned_to ?? ownerId,
      });
    }
    const removed = await client.from("sca_dossiers").delete().eq("id", id).eq("owner_id", ownerId).select("id");
    if (removed.error) throw new Error("Không xóa được hồ sơ.");
    if ((removed.data ?? []).length > 0) deleted += 1;
  }
  return deleted;
}
