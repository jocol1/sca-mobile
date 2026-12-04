import { SCA_CONTACT_SOURCES, SCA_VISIBILITIES, type ScaContactSource, type ScaVisibility } from "../../_shared/sca/vendor/scaStages.ts";
import { SCA_DIRECTORY_SORT_FIELDS, type ScaDirectorySortField } from "./directoryRepo.ts";
import { encodeScaSourceOrigin, parseScaSourceOrigin } from "./sourceOrigin.ts";

export function parseSourceParam(raw: string | undefined): ScaContactSource | null {
  if (!raw) return null;
  return (SCA_CONTACT_SOURCES as readonly string[]).includes(raw) ? (raw as ScaContactSource) : null;
}

export function parseSourceOriginParam(raw: string | undefined): string | undefined {
  const parsed = parseScaSourceOrigin(raw);
  return parsed ? encodeScaSourceOrigin(parsed) : undefined;
}

export function parseVisibilityParam(raw: string | undefined): ScaVisibility | null {
  if (!raw) return null;
  return (SCA_VISIBILITIES as readonly string[]).includes(raw) ? (raw as ScaVisibility) : null;
}

export function decodeRef(raw: string | undefined): string {
  if (!raw) return "";
  try {
    return decodeURIComponent(raw);
  } catch {
    return raw;
  }
}

export function parseSortByParam(raw: string | undefined): ScaDirectorySortField | undefined {
  if (!raw) return undefined;
  return (SCA_DIRECTORY_SORT_FIELDS as readonly string[]).includes(raw) ? (raw as ScaDirectorySortField) : undefined;
}

export function parseSortDirParam(raw: string | undefined): "asc" | "desc" | undefined {
  if (raw === "asc" || raw === "desc") return raw;
  return undefined;
}

export function parseIsoDateParam(raw: string | undefined): string | undefined {
  if (!raw) return undefined;
  const ms = Date.parse(raw);
  if (Number.isNaN(ms)) return undefined;
  return new Date(ms).toISOString();
}

const SCA_HAS_SOCIAL = ["zalo", "linkedin", "facebook", "whatsapp", "telegram", "website"] as const;
export type ScaHasSocial = (typeof SCA_HAS_SOCIAL)[number];

export function parseHasSocialParam(raw: string | undefined): ScaHasSocial | undefined {
  if (!raw) return undefined;
  return (SCA_HAS_SOCIAL as readonly string[]).includes(raw) ? (raw as ScaHasSocial) : undefined;
}

export function parseOptionalFlagParam(raw: string | null): boolean | undefined {
  if (raw === "1") return true;
  if (raw === "0") return false;
  return undefined;
}

export function parseDateScopeParam(raw: string | null | undefined): "today" | "month" | undefined {
  if (raw === "today" || raw === "month") return raw;
  return undefined;
}

export function parseYmdParam(raw: string | null | undefined): string | undefined {
  if (!raw) return undefined;
  return /^\d{4}-\d{2}-\d{2}$/.test(raw) ? raw : undefined;
}
