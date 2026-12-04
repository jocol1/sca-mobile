import type { SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";
import { peerPhonesFromDossiers, peersFromPhoneMap, type SmartMessagePeer } from "../../_shared/sca/core/smartMessages.ts";
import { listScaDossiers } from "./dossierRepo.ts";
import { findUserIdsByPhones } from "./userByPhone.ts";

export async function listSmartMessagePeers(
  client: SupabaseClient,
  ownerId: string,
): Promise<SmartMessagePeer[]> {
  const rows = peerPhonesFromDossiers(await listScaDossiers(client, ownerId));
  return peersFromPhoneMap(
    rows,
    await findUserIdsByPhones(
      client,
      rows.map((row) => row.phone),
      ownerId,
    ),
  );
}
