import { advisorCatalogEntries } from "../../_shared/sca/core/advisorsEn.ts";
import { commGuideCatalogEntries, weekdayCatalogEntries } from "../../_shared/sca/core/commGuideEn.ts";
import { roleCatalogEntries } from "../../_shared/sca/core/portraitEn.ts";
import { followsScaLang, msgId, sourceHash } from "../../_shared/sca/i18n/core.ts";
import { sca } from "../../_shared/sca/i18n/scaModule.ts";
import { suggestionCatalogEntries } from "./fieldSuggestionsEn.ts";
import { smartContact } from "./locales/smartContact.ts";

export type ScaSourceEntry = { id: string; section: string; key: string; vi: string; en: string; hash: string };

type Entry = { default?: unknown; vi?: unknown; en?: unknown };

/** Sidebar 2 labels that follow the SCA language (`isScaNavKey`). */
const nav: Record<string, Entry> = {
  scaSection: { default: "SCA", en: "SCA", vi: "SCA" },
  scaGroupDashboard: { default: "Dashboard", en: "Dashboard", vi: "Dashboard" },
  scaGroupSources: { default: "Contact Source", en: "Contact Source", vi: "Contact Source" },
  scaGroupContacts: { default: "Smart Contact", en: "Smart Contact", vi: "Smart Contact" },
  scaGroupRelationshipMap: { default: "Relationship Map", en: "Relationship Map", vi: "Relationship Map" },
  scaGroupInteractions: { default: "Lịch gặp gỡ", en: "Meetings", vi: "Lịch gặp gỡ" },
  scaModule: { default: "Hồ sơ một người", en: "One-person dossier", vi: "Hồ sơ một người" },
  scaDashboard: { default: "Tổng quan", en: "Overview", vi: "Tổng quan" },
  scaDashOpportunity: { default: "Cơ hội", en: "Opportunities", vi: "Cơ hội" },
  scaDashAlerts: { default: "Cảnh báo", en: "Alerts", vi: "Cảnh báo" },
  scaSourceAll: { default: "Tất cả dữ liệu", en: "All data", vi: "Tất cả dữ liệu" },
  scaSourceImport: { default: "Import dữ liệu", en: "Import data", vi: "Import dữ liệu" },
  scaSourceDuplicates: { default: "Trùng lặp & Làm sạch", en: "Duplicates & cleanup", vi: "Trùng lặp & Làm sạch" },
  scaAllSmart: { default: "Tất cả Smart Contact", en: "All Smart Contacts", vi: "Tất cả Smart Contact" },
  scaStrategyGroups: { default: "Nhóm chiến lược", en: "Strategy groups", vi: "Nhóm chiến lược" },
  scaPriorityFollow: { default: "Theo dõi ưu tiên", en: "Priority follow-up", vi: "Theo dõi ưu tiên" },
  scaContacts: { default: "Danh bạ", en: "Contacts", vi: "Danh bạ" },
  scaNotes: { default: "Note list", en: "Note list", vi: "Note list" },
  scaScanCard: { default: "Scan Namecard", en: "Scan namecard", vi: "Scan Namecard" },
  scaScanDocument: { default: "Scan tài liệu", en: "Scan documents", vi: "Scan tài liệu" },
  scaRelationships: { default: "Quan hệ", en: "Relationships", vi: "Quan hệ" },
  scaChat: { default: "Chat AI", en: "AI Chat", vi: "Chat AI" },
  scaMessages: { default: "Tin nhắn", en: "Messages", vi: "Tin nhắn" },
  scaIntegrations: { default: "Tích hợp", en: "Integrations", vi: "Tích hợp" },
  scaStorage: { default: "Lưu trữ", en: "Storage", vi: "Lưu trữ" },
  scaSettings: { default: "Cài đặt", en: "Settings", vi: "Cài đặt" },
};

const sections: Record<string, Record<string, Entry>> = { sca, smartContact, nav };

let cached: ScaSourceEntry[] | null = null;

/** Every text that follows the SCA language, with the vi/en source the AI translates from. */
export function scaSourceCatalog(): ScaSourceEntry[] {
  if (cached) return cached;
  const rows: ScaSourceEntry[] = [];
  for (const section of ["sca", "smartContact", "nav"] as const) {
    const data = sections[section];
    for (const [key, entry] of Object.entries(data ?? {})) {
      if (!followsScaLang(section, key) || !entry || typeof entry !== "object") continue;
      const vi = typeof entry.vi === "string" ? entry.vi : typeof entry.default === "string" ? entry.default : "";
      const en = typeof entry.en === "string" ? entry.en : vi;
      if (!vi && !en) continue;
      rows.push({ id: msgId(section, key), section, key, vi, en, hash: sourceHash(vi, en) });
    }
  }
  for (const entry of [
    ...advisorCatalogEntries(),
    ...roleCatalogEntries(),
    ...suggestionCatalogEntries(),
    ...commGuideCatalogEntries(),
    ...weekdayCatalogEntries(),
  ]) {
    rows.push({ ...entry, section: "data", key: entry.id.slice("data.".length), hash: sourceHash(entry.vi, entry.en) });
  }
  cached = rows;
  return rows;
}
