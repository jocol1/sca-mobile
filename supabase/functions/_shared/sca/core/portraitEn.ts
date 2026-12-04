import { PORTRAIT_ROLES, roleLabel, traitLabel, type PortraitLabelSet, type PortraitRoleId, type ScaPortrait } from "./portrait.ts";
import type { ScaTr } from "../i18n/core.ts";

/** English for the 18 portrait roles. Vietnamese lives in `portrait.ts`; stored data keeps the role id. */
const ROLE_EN: Record<PortraitRoleId, { label: string; business: string; hint: string }> = {
  minh_chu: { label: "Sovereign", business: "Business owner", hint: "Rallies and leads" },
  ba_chu: { label: "Overlord", business: "Founder / empire builder", hint: "Ambitious, dominant" },
  thu_linh: { label: "Chieftain", business: "Team leader", hint: "Hands-on leader" },
  quan_su: { label: "Strategist", business: "Strategy director", hint: "Far-sighted, plans ahead" },
  muu_si: { label: "Tactician", business: "Strategy advisor", hint: "Analyses, proposes schemes" },
  an_si: { label: "Recluse", business: "Independent advisor", hint: "Deep, independent" },
  dai_tuong: { label: "Grand general", business: "Chief operating officer", hint: "Orchestrates the whole" },
  tuong_quan: { label: "General", business: "Department head", hint: "Decisive, battle-tested" },
  tien_phong: { label: "Vanguard", business: "Pioneer", hint: "Pioneers, goes first" },
  su_gia: { label: "Envoy", business: "External representative", hint: "Diplomat, representative" },
  thuyet_khach: { label: "Persuader", business: "Negotiator", hint: "Persuades, negotiates" },
  lien_minh: { label: "Alliance builder", business: "Partnership builder", hint: "Connects, cooperates" },
  te_tuong: { label: "Chancellor", business: "Systems organiser", hint: "Governs, runs operations" },
  trong_than: { label: "Trusted minister", business: "Operations manager", hint: "Loyal, steady" },
  giam_quan: { label: "Overseer", business: "Systems controller", hint: "Supervises, disciplined" },
  hien_si: { label: "Sage", business: "Trusted advisor", hint: "Virtuous, respected" },
  hoc_gia: { label: "Scholar", business: "Specialist", hint: "Knowledge, research" },
  danh_si: { label: "Luminary", business: "Influencer", hint: "Renowned, influential" },
};

const id = (role: PortraitRoleId, field: "label" | "biz" | "hint") => `data.role.${role}.${field}`;

export function roleText(role: PortraitRoleId, tr: ScaTr, set: PortraitLabelSet = "history"): { label: string; hint: string } {
  const business = set === "business";
  return {
    label: business
      ? tr(id(role, "biz"), PORTRAIT_ROLES[role].business, ROLE_EN[role].business)
      : tr(id(role, "label"), PORTRAIT_ROLES[role].label, ROLE_EN[role].label),
    hint: tr(id(role, "hint"), PORTRAIT_ROLES[role].hint, ROLE_EN[role].hint),
  };
}

/** Role chip text; a role typed by the user is shown as written. */
export function roleLabelIn(portrait: ScaPortrait, tr: ScaTr): string {
  if (portrait.customRole.trim() || !portrait.role) return roleLabel(portrait);
  return roleText(portrait.role, tr, portrait.labelSet).label;
}

/** Trait chip text: the role's default hint follows the language; a trait the user wrote is shown as written. */
export function traitLabelIn(portrait: ScaPortrait, tr: ScaTr): string {
  const shown = traitLabel(portrait);
  if (!portrait.role) return shown;
  return shown === PORTRAIT_ROLES[portrait.role].hint ? roleText(portrait.role, tr).hint : shown;
}

/** vi/en sources for the translation store. */
export function roleCatalogEntries(): { id: string; vi: string; en: string }[] {
  return (Object.keys(ROLE_EN) as PortraitRoleId[]).flatMap((role) => [
    { id: id(role, "label"), vi: PORTRAIT_ROLES[role].label, en: ROLE_EN[role].label },
    { id: id(role, "biz"), vi: PORTRAIT_ROLES[role].business, en: ROLE_EN[role].business },
    { id: id(role, "hint"), vi: PORTRAIT_ROLES[role].hint, en: ROLE_EN[role].hint },
  ]);
}
