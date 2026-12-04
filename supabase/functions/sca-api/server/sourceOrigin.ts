import { SCA_CONTACT_SOURCES, type ScaContactSource } from "../../_shared/sca/vendor/scaStages.ts";

const PERSONAL_KINDS = ["google", "import", "scan_card", "manual"] as const;

export type ScaSourceOrigin = {
  source: ScaContactSource;
  sourceKind?: (typeof PERSONAL_KINDS)[number];
  sourceDetail?: string;
};

function asPersonalKind(raw: string): ScaSourceOrigin["sourceKind"] | undefined {
  return (PERSONAL_KINDS as readonly string[]).includes(raw) ? (raw as ScaSourceOrigin["sourceKind"]) : undefined;
}

export function encodeScaSourceOrigin(origin: ScaSourceOrigin): string {
  if (!origin.sourceKind) return origin.source;
  return origin.sourceDetail ? `${origin.sourceKind}:${origin.sourceDetail}` : origin.sourceKind;
}

export function parseScaSourceOrigin(raw: string | null | undefined): ScaSourceOrigin | null {
  const value = raw?.trim();
  if (!value) return null;
  if ((SCA_CONTACT_SOURCES as readonly string[]).includes(value)) return { source: value as ScaContactSource };
  const colon = value.indexOf(":");
  const kindRaw = colon === -1 ? value : value.slice(0, colon);
  const kind = asPersonalKind(kindRaw);
  if (!kind) return null;
  const detail = colon === -1 ? "" : value.slice(colon + 1).trim();
  return detail ? { source: "external", sourceKind: kind, sourceDetail: detail } : { source: "external", sourceKind: kind };
}

export function rowMatchesSourceOrigin(
  row: { source: string; source_kind?: string | null; source_detail?: string | null },
  params: { source?: string; sourceOrigin?: string },
): boolean {
  const origin = parseScaSourceOrigin(params.sourceOrigin) ?? parseScaSourceOrigin(params.source);
  if (!origin) return true;
  if (row.source !== origin.source) return false;
  if (!origin.sourceKind) return true;
  const kind = (row.source_kind ?? "").trim();
  if (origin.sourceKind === "manual") return kind !== "google" && kind !== "import" && kind !== "scan_card";
  if (kind !== origin.sourceKind) return false;
  const detail = (row.source_detail ?? "").trim();
  if (origin.sourceDetail) return detail === origin.sourceDetail;
  if (origin.sourceKind === "google" || origin.sourceKind === "import") return !detail;
  return true;
}
