import { SCA_FIELD_KEYS, type ScaFieldKey } from "./types.ts";

export type ScaFieldInput = {
  variant: "line" | "area";
  rows?: number;
  wide?: boolean;
  required?: boolean;
  inputMode?: "text" | "tel" | "numeric";
};

/** How each field is typed — one person, in detail. Empty fields are not saved. */
export const SCA_FIELD_INPUT: Record<ScaFieldKey, ScaFieldInput> = {
  alias: { variant: "line" },
  full_name: { variant: "line" },
  phone: { variant: "line", inputMode: "tel" },
  birth_date: { variant: "line" },
  company: { variant: "line" },
  title: { variant: "line" },
  sector: { variant: "line" },
  hometown: { variant: "line" },
  position: { variant: "area", rows: 3 },
  capability: { variant: "area", rows: 3 },
  experience: { variant: "area", rows: 4, wide: true },
  achievement: { variant: "area", rows: 4, wide: true },
  personal_note: { variant: "area", rows: 4, wide: true },
  portrait: { variant: "area", rows: 3, wide: true },
  personality: { variant: "area", rows: 6, wide: true },
  temperament: { variant: "area", rows: 3 },
  values: { variant: "area", rows: 3 },
  thinking: { variant: "area", rows: 3 },
  communication: { variant: "area", rows: 6 },
  decision_style: { variant: "area", rows: 6 },
  action_style: { variant: "area", rows: 3 },
  priority: { variant: "area", rows: 3, wide: true },
  relationship_style: { variant: "area", rows: 6, wide: true },
  motive: { variant: "area", rows: 5 },
  benefit: { variant: "area", rows: 5 },
  driver: { variant: "area", rows: 4, wide: true },
  power_source: { variant: "area", rows: 4, wide: true },
  influenced_by: { variant: "area", rows: 4 },
  influences: { variant: "line" },
  above: { variant: "line" },
  approver: { variant: "line" },
  respected: { variant: "line" },
  advisor: { variant: "line" },
  aligned: { variant: "line" },
  introducer: { variant: "line" },
  rival: { variant: "line" },
  trusted: { variant: "line" },
  partner: { variant: "area", rows: 3, wide: true },
  mentioned: { variant: "area", rows: 2 },
  link: { variant: "line" },
  strength: { variant: "area", rows: 5 },
  risk: { variant: "area", rows: 5 },
  on_opportunity: { variant: "area", rows: 6, wide: true },
  on_conflict: { variant: "area", rows: 6, wide: true },
  on_pressure: { variant: "area", rows: 6, wide: true },
  psych_shift: { variant: "area", rows: 6, wide: true },
  interaction: { variant: "line" },
  life_event: { variant: "line" },
  commitment: { variant: "area", rows: 3 },
  deadline: { variant: "line" },
  strategy: { variant: "area", rows: 5, wide: true },
  trust_building: { variant: "area", rows: 4, wide: true },
  opportunity: { variant: "area", rows: 5, wide: true },
  counsel: { variant: "area", rows: 4, wide: true },
};

export const SCA_IDENTITY_KEYS: ScaFieldKey[] = ["alias", "full_name"];

export function everyFieldHasInputSpec(): boolean {
  return SCA_FIELD_KEYS.every((key) => SCA_FIELD_INPUT[key] != null);
}

/** Bí danh hoặc tên — một trong hai, đang được giữ, là đủ để lưu. */
export function hasRequiredIdentity(
  fields: { key: ScaFieldKey; value: string; kept?: boolean }[],
): boolean {
  return SCA_IDENTITY_KEYS.some((key) =>
    fields.some((field) => field.key === key && field.kept !== false && field.value.trim().length > 0),
  );
}
