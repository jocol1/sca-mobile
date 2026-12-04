import type { ScaDossier as CoreDossier, ScaSavedField as CoreSavedField } from "./sca/types";

export const SCA_FIELD_KEYS = [
  "alias",
  "full_name",
  "phone",
  "email",
  "birth_date",
  "company",
  "title",
  "sector",
  "hometown",
  "position",
  "capability",
  "experience",
  "achievement",
  "personal_note",
  "portrait",
  "introducer",
] as const;

export type ScaFieldKey = (typeof SCA_FIELD_KEYS)[number] | string;
export type ScaKind = "fact" | "observation" | "hypothesis";

export type ScaSavedField = {
  key: ScaFieldKey;
  value: string;
  kind: ScaKind;
  excerpt: string;
};

export type ScaDraftField = ScaSavedField & { id: string };

export type ScaStage = "source" | "smart";

export type ScaDossier = {
  id: string;
  displayName: string;
  sourceText: string;
  fields: ScaSavedField[];
  createdAt: string;
  stage?: ScaStage;
  sourceKey?: string | null;
  archivedAt?: string | null;
  isFavorite?: boolean;
  pinnedAt?: string | null;
};

export type ScaMeetingStatus = "planned" | "done" | "cancelled";

export type ScaMeeting = {
  id: string;
  dossierId: string | null;
  dossierName?: string | null;
  title: string;
  notes: string;
  startsAt: string;
  endsAt: string | null;
  location: string;
  status: ScaMeetingStatus;
  allDay: boolean;
};

export type ScaThread = {
  id: string;
  dossierId: string | null;
  dossierName?: string | null;
  title: string;
  updatedAt: string;
  preview?: string;
  lastAt?: string | null;
};

export type ScaMessageDirection = "out" | "in";

export type ScaMessage = {
  id: string;
  threadId: string;
  body: string;
  createdAt: string;
  direction: ScaMessageDirection;
};

export type ScaDashboardStats = {
  totalSmart: number;
  totalSource: number;
  new7d: number;
  missingPhone: number;
  meetingsToday: number;
  openThreads: number;
  upcomingMeetings: ScaMeeting[];
  /** Cuộc hẹn trong ngày (kể cả đã qua giờ). */
  todayMeetings: ScaMeeting[];
  /** Smart thiếu counsel_ask / counsel — gợi ý chuẩn bị. */
  needPrep: number;
};

export type ScaUserSettings = {
  language: string;
  remindersEnabled: boolean;
};

export const SCA_TAB_IDS = [
  "profile",
  "personality",
  "motive",
  "relations",
  "history",
  "strategy",
  "counsel",
  "library",
] as const;

export type ScaTabId = (typeof SCA_TAB_IDS)[number];

export const SCA_CARD_KEYS: ScaFieldKey[] = [
  "alias",
  "full_name",
  "phone",
  "email",
  "birth_date",
  "company",
  "title",
  "introducer",
  "sector",
  "hometown",
];

export const SCA_WIDE_KEYS: ScaFieldKey[] = ["experience", "capability", "achievement"];

export const SCA_LIST_FILTERS = ["all", "recent", "favorite", "company"] as const;
export type ScaListFilter = (typeof SCA_LIST_FILTERS)[number];

export const SCA_SOURCE_MAX = 8000;
export const SCA_VALUE_MAX = 500;
export const SCA_FIELD_MAX = 80;

/** App dossiers still carry `stage` and extra field keys. Core functions take the web dossier shape. */
export function asCoreDossier(row: ScaDossier): CoreDossier {
  return row as unknown as CoreDossier;
}

export function asCoreFields(fields: ScaSavedField[]): CoreSavedField[] {
  return fields as unknown as CoreSavedField[];
}
