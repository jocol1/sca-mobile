import type { SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";
import { SCA_SOURCE_MAX } from "../../_shared/sca/constants.ts";
import { contactIdentity, sameContact, type ContactsImportResult } from "../../_shared/sca/core/contactsTransfer.ts";
import { insertScaDossier, listScaDossiers, parseSaveInput } from "./dossierRepo.ts";

/**
 * Add the contacts of an exported file. Each is checked like a normal save; one that is already in the list (same name,
 * same phone when both have one) is skipped, one that is not valid is counted and left out, and the rest still go in.
 */
export async function importContacts(client: SupabaseClient, ownerId: string, items: unknown[]): Promise<ContactsImportResult> {
  const existing = await listScaDossiers(client, ownerId, { includeArchived: true });
  const known = existing.map((dossier) => contactIdentity(dossier.displayName, dossier.fields));
  const result: ContactsImportResult = { created: 0, skipped: 0, failed: 0 };
  for (const item of items) {
    const row = (item && typeof item === "object" ? item : {}) as { sourceText?: unknown; fields?: unknown; displayName?: unknown; sourceKey?: unknown };
    try {
      const sourceText = typeof row.sourceText === "string" && row.sourceText.trim() ? row.sourceText.slice(0, SCA_SOURCE_MAX) : typeof row.displayName === "string" ? row.displayName : "";
      const input = parseSaveInput({ sourceText, fields: row.fields });
      const identity = contactIdentity(typeof row.displayName === "string" ? row.displayName : "", input.fields);
      const name = identity.name ? identity : contactIdentity(input.fields.find((field) => field.key === "alias" || field.key === "full_name")?.value ?? "", input.fields);
      if (known.some((other) => sameContact(name, other))) {
        result.skipped += 1;
        continue;
      }
      await insertScaDossier(client, ownerId, { ...input, sourceKey: typeof row.sourceKey === "string" && row.sourceKey ? row.sourceKey : null });
      known.push(name);
      result.created += 1;
    } catch {
      result.failed += 1;
    }
  }
  return result;
}
