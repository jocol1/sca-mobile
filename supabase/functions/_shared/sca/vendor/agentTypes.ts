import type { ScaContactSource } from "./scaStages.ts";

/** Confirm-card tools. Copied from smart-contact-ai/types/chat.types.ts (T1.1). */
export const SCA_AGENT_TOOLS = [
  "create_relation",
  "delete_relation",
  "create_contact",
  "update_contact",
  "delete_contact",
  "set_contact_visibility",
  "add_tags",
  "set_notes",
  "create_follow_up",
  "complete_follow_up",
  "log_interaction",
  "merge_duplicates",
  "promote_to_smart",
  "demote_from_smart",
  "update_smart_profile",
  "set_smart_favorite",
  "merge_smart_profiles",
  "create_smart_person",
  "add_group_members",
  "create_contact_note",
  "create_personal_note",
  "scan_duplicates",
  "resolve_duplicate",
  "ignore_duplicate",
] as const;
export type ScaAgentToolName = (typeof SCA_AGENT_TOOLS)[number];

export type ScaNameCandidate = {
  source: ScaContactSource;
  source_ref: string;
  full_name: string;
  job_title: string | null;
  company: string | null;
};

export type ScaNameResolution =
  | { status: "resolved"; source: ScaContactSource; source_ref: string; full_name: string }
  | { status: "ambiguous"; query: string; candidates: ScaNameCandidate[] }
  | { status: "not_found"; query: string };

export type ScaAgentProposal = {
  tool: ScaAgentToolName;
  args: Record<string, unknown>;
  preview: string;
  resolved?: Record<string, ScaNameResolution>;
};
