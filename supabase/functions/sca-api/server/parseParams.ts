import { SCA_CONTACT_SOURCES, type ScaContactSource } from "../../_shared/sca/vendor/scaStages.ts";

export function parseSourceParam(raw: string | undefined): ScaContactSource | null {
  if (!raw) return null;
  return (SCA_CONTACT_SOURCES as readonly string[]).includes(raw) ? (raw as ScaContactSource) : null;
}
