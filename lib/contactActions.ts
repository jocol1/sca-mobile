import type { ScaDossier } from "./types";

const SHARE_KEYS = ["full_name", "alias", "title", "company", "phone", "email", "sector"] as const;

export function telHref(phone: string): string | null {
  const digits = phone.replace(/[^\d+]/g, "");
  return digits.replace(/\D/g, "").length >= 8 ? `tel:${digits}` : null;
}

export function smsHref(phone: string): string | null {
  const digits = phone.replace(/[^\d+]/g, "");
  return digits.replace(/\D/g, "").length >= 8 ? `sms:${digits}` : null;
}

/** https://zalo.me/<number> opens a Zalo chat; null when the number is too short. */
export function zaloHref(phone: string): string | null {
  const digits = phone.replace(/[^\d]/g, "");
  return digits.length >= 8 ? `https://zalo.me/${digits}` : null;
}

export function waHref(phone: string): string | null {
  let digits = phone.replace(/[^\d]/g, "");
  if (digits.length < 8) return null;
  if (digits.startsWith("0")) digits = `84${digits.slice(1)}`;
  return `https://wa.me/${digits}`;
}

export function mailHref(email: string): string | null {
  const value = email.trim();
  return /.+@.+\..+/.test(value) ? `mailto:${value}` : null;
}

export function shareDossierText(dossier: ScaDossier, labelOf: (key: string) => string): string {
  return SHARE_KEYS.map((key) => {
    const value = dossier.fields.find((field) => field.key === key)?.value.trim();
    return value ? `${labelOf(key)}: ${value}` : null;
  })
    .filter((row): row is string => Boolean(row))
    .join("\n");
}
