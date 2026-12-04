export const SCA_FIELD_KEYS = [
  "alias",
  "full_name",
  "phone",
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
  // Tâm lý & hành vi, in display order (SCA_PSYCH_ORDER), then the older keys only shown when filled
  "communication",
  "personality",
  "decision_style",
  "on_opportunity",
  "on_pressure",
  "on_conflict",
  "relationship_style",
  "psych_shift",
  "temperament",
  "values",
  "thinking",
  "action_style",
  "motive",
  "benefit",
  "driver",
  "priority",
  "power_source",
  "influenced_by",
  "above",
  "approver",
  "respected",
  "advisor",
  "aligned",
  "introducer",
  "rival",
  "trusted",
  "influences",
  "partner",
  "mentioned",
  "link",
  "strength",
  "risk",
  "interaction",
  "life_event",
  "commitment",
  "deadline",
  "strategy",
  "trust_building",
  "opportunity",
  "counsel",
] as const;

export const SCA_KINDS = ["fact", "observation", "hypothesis"] as const;

/** The 8 dossier tabs, in reading order ("personality" is the merged "Tâm lý & hành vi" tab). */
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

export type ScaFieldKey = (typeof SCA_FIELD_KEYS)[number];
export type ScaKind = (typeof SCA_KINDS)[number];
export type ScaTabId = (typeof SCA_TAB_IDS)[number];

export type ScaDraftField = {
  id: string;
  key: ScaFieldKey;
  value: string;
  kind: ScaKind;
  excerpt: string;
};

export type ScaReviewField = ScaDraftField & { kept: boolean };

export type ScaSavedField = {
  key: ScaFieldKey;
  value: string;
  kind: ScaKind;
  excerpt: string;
};

export type ScaDossier = {
  id: string;
  displayName: string;
  sourceText: string;
  fields: ScaSavedField[];
  createdAt: string;
  sourceKey?: string | null;
  archivedAt?: string | null;
  /** Starred in the contact list; undefined when the server did not send it (e.g. after a write). */
  isFavorite?: boolean;
  /** ISO time when pinned to the top of the list; missing/null = not pinned. */
  pinnedAt?: string | null;
};

/** AI suggestion for an AI + user tab, waiting for the user to accept, edit or drop. */
export type ScaAiProposal = { id: string; key: ScaFieldKey; value: string; reason: string };

export type ScaStrengthLimits = {
  strengths: string[];
  dependencies: string[];
  limits: string[];
  risks: string[];
};

export type ScaCounselOption = { title: string; steps: string[]; when: string };

export type ScaCounsel = {
  summary: string;
  options: ScaCounselOption[];
  avoid: string[];
  nextQuestions: string[];
};

/**
 * Written by "AI phân tích" into sca_dossiers.ai_analysis, apart from fields so saving the form never
 * overwrites it. Loaded per person, not with the list.
 */
/** Suggested living plan for tab Chiến lược quan hệ; the user still picks what to apply. */
export type ScaStrategySuggestion = {
  goals: Array<"acquaint" | "maintain" | "business" | "partner" | "learn" | "other">;
  customGoal: string;
  status: "new" | "met" | "cooperating" | "close" | "";
  weGive: string;
  theyGive: string;
  actions: { title: string; kind: "task" | "event"; date: string }[];
};

export type ScaAiAnalysis = {
  generatedAt: string;
  proposals: ScaAiProposal[];
  strengthLimits: ScaStrengthLimits;
  counsel: ScaCounsel;
  strategyPlan: ScaStrategySuggestion;
};
