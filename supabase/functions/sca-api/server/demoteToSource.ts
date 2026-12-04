import type { SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";
import { splitSourceKey } from "../../_shared/sca/core/fromDirectory.ts";
import type { ScaDossier } from "../../_shared/sca/types.ts";
import { listScaDossiers, parseDossierId, setScaDossierArchived } from "./dossierRepo.ts";
import { listSmartProfiles, upsertSmartProfile } from "./smartProfileRepo.ts";

export const SCA_DEMOTE_MAX = 40;

/** One id (existing callers) or a unique list, capped so a mis-click cannot empty the whole Smart list. */
export function parseDemoteIds(body: unknown): string[] {
  if (!body || typeof body !== "object") throw new Error("Chưa chọn hồ sơ.");
  const row = body as { id?: unknown; ids?: unknown };
  const raw = Array.isArray(row.ids) ? row.ids : row.id != null ? [row.id] : [];
  const ids = [...new Set(raw.map((item) => parseDossierId(item)))].slice(0, SCA_DEMOTE_MAX);
  if (!ids.length) throw new Error("Chưa chọn hồ sơ.");
  return ids;
}

export async function demoteDossierToSource(
  client: SupabaseClient,
  ownerId: string,
  dossierId: string,
): Promise<ScaDossier> {
  const id = parseDossierId(dossierId);
  const dossiers = await listScaDossiers(client, ownerId, { includeArchived: true });
  const dossier = dossiers.find((item) => item.id === id);
  if (!dossier) throw new Error("Không thấy hồ sơ này.");
  const archived = await setScaDossierArchived(client, ownerId, id, true);
  const profiles = await listSmartProfiles(client, ownerId);
  const profile = profiles.find((item) => item.dossier_id === id);
  const split = profile
    ? { source: profile.source, source_ref: profile.source_ref }
    : dossier.sourceKey
      ? splitSourceKey(dossier.sourceKey)
      : null;
  if (split) {
    await upsertSmartProfile(client, ownerId, {
      source: split.source,
      source_ref: split.source_ref,
      status: "source",
      data_status: profile?.data_status ?? "valid",
      dossier_id: id,
      assigned_to: profile?.assigned_to ?? ownerId,
    });
  }
  return archived;
}
