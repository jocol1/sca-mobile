import type { SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";
import { peerContactsFromDossiers, peersFromContactMatches, type SmartMessagePeer } from "../../_shared/sca/core/smartMessages.ts";
import { listScaDossiers } from "./dossierRepo.ts";
import { findUserIdsByContacts } from "./userByPhone.ts";

/** Saved Smart Contacts with an app account, matched by phone or email. */
export async function listSmartMessagePeers(
  client: SupabaseClient,
  ownerId: string,
): Promise<SmartMessagePeer[]> {
  const rows = peerContactsFromDossiers(await listScaDossiers(client, ownerId));
  const { byPhone, byEmail } = await findUserIdsByContacts(
    client,
    rows.flatMap((row) => (row.phone ? [row.phone] : [])),
    rows.flatMap((row) => row.emails),
    ownerId,
  );
  return peersFromContactMatches(rows, byPhone, byEmail);
}
