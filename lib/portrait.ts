/** Portrait JSON (role / figure / trait) — subset of CRM portrait. */

export type ScaPortrait = {
  role?: string;
  figure?: string;
  trait?: string;
  source?: "ai" | "manual" | "confirmed";
  pinned?: boolean;
};

export const PORTRAIT_ROLES = [
  "Quyết định",
  "Ảnh hưởng",
  "Thực thi",
  "Cổng thông tin",
  "Đối tác",
  "Đối thủ",
  "Cố vấn",
  "Khác",
] as const;

export const PORTRAIT_TRAITS = [
  "Thận trọng",
  "Nhanh",
  "Quan hệ",
  "Logic",
  "Uy tín",
  "Giá",
  "Khác",
] as const;

export function readPortrait(value: string): ScaPortrait {
  const trimmed = value.trim();
  if (!trimmed) return {};
  if (trimmed.startsWith("{")) {
    try {
      const raw = JSON.parse(trimmed) as Record<string, unknown>;
      return {
        role: typeof raw.role === "string" ? raw.role : undefined,
        figure: typeof raw.figure === "string" ? raw.figure : undefined,
        trait: typeof raw.trait === "string" ? raw.trait : undefined,
        source:
          raw.source === "ai" || raw.source === "manual" || raw.source === "confirmed"
            ? raw.source
            : undefined,
        pinned: raw.pinned === true,
      };
    } catch {
      return { role: trimmed.slice(0, 40), source: "manual" };
    }
  }
  return { role: trimmed.slice(0, 40), source: "manual" };
}

export function writePortrait(portrait: ScaPortrait): string {
  const payload = {
    role: portrait.role?.trim() || "",
    figure: portrait.figure?.trim() || "",
    trait: portrait.trait?.trim() || "",
    source: portrait.source ?? "manual",
    pinned: portrait.pinned === true,
  };
  if (!payload.role && !payload.figure && !payload.trait) return "";
  return JSON.stringify(payload);
}
