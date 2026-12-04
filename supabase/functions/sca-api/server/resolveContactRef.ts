import type { SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";
import { listDirectory } from "./directoryRepo.ts";
import { pickNameMatches } from "./pickNameMatches.ts";
import { SCA_CONTACT_SOURCES, type ScaContactSource } from "../../_shared/sca/vendor/scaStages.ts";
import type { ScaAgentProposal, ScaNameResolution } from "../../_shared/sca/vendor/agentTypes.ts";

function asHint(raw: unknown): { name?: string; source?: string; source_ref?: string } | null {
  if (!raw || typeof raw !== "object") return null;
  const o = raw as Record<string, unknown>;
  return {
    name: typeof o.name === "string" ? o.name : undefined,
    source: typeof o.source === "string" ? o.source : undefined,
    source_ref: typeof o.source_ref === "string" ? o.source_ref : undefined,
  };
}

export async function resolveContactByName(
  client: SupabaseClient,
  name: string,
): Promise<ScaNameResolution> {
  const q = name.trim();
  if (!q) return { status: "not_found", query: name };
  const { rows } = await listDirectory(client, { search: q, limit: 8, offset: 0 });
  return pickNameMatches(rows, q);
}

export async function attachProposalResolutions(
  client: SupabaseClient,
  proposal: ScaAgentProposal,
): Promise<ScaAgentProposal> {
  const resolved: Record<string, ScaNameResolution> = { ...(proposal.resolved ?? {}) };
  const slots: Array<[string, unknown]> = [
    ["from", proposal.args.from],
    ["to", proposal.args.to],
    ["contact", proposal.args.contact],
    ["keep", proposal.args.keep],
    ["drop", proposal.args.drop],
  ];
  if (typeof proposal.args.source === "string" && typeof proposal.args.source_ref === "string") {
    const source = proposal.args.source;
    const source_ref = proposal.args.source_ref;
    if ((SCA_CONTACT_SOURCES as readonly string[]).includes(source)) {
      resolved.contact = {
        status: "resolved",
        source: source as ScaContactSource,
        source_ref,
        full_name: typeof proposal.args.full_name === "string" ? proposal.args.full_name : source_ref,
      };
    }
  }
  for (const [slot, raw] of slots) {
    const hint = asHint(raw);
    if (!hint) continue;
    if (hint.source && hint.source_ref && (SCA_CONTACT_SOURCES as readonly string[]).includes(hint.source)) {
      resolved[slot] = {
        status: "resolved",
        source: hint.source as ScaContactSource,
        source_ref: hint.source_ref,
        full_name: hint.name ?? hint.source_ref,
      };
      continue;
    }
    if (hint.name) {
      resolved[slot] = await resolveContactByName(client, hint.name);
    }
  }
  return { ...proposal, resolved };
}
