export const SCA_STAGES = ["extract", "embed", "route", "generate"] as const;
export type ScaStage = (typeof SCA_STAGES)[number];

export const SCA_STAGE_CAPABILITY: Record<ScaStage, ScaModelCapability> = {
  extract: "vision",
  embed: "embedding",
  route: "chat",
  generate: "chat",
};

export const SCA_STAGE_LABELS: Record<ScaStage, { vi: string; en: string; hint: string }> = {
  extract: {
    vi: "Chuẩn hoá dữ liệu (OCR → JSON)",
    en: "Extract (OCR → JSON)",
    hint: "Cần model có khả năng vision.",
  },
  embed: {
    vi: "Tạo vector (Embedding)",
    en: "Embed",
    hint: "Cần model embedding. Đổi model sẽ đánh stale toàn bộ chỉ mục.",
  },
  route: {
    vi: "Phân tích & suy luận (Agent Router)",
    en: "Route",
    hint: "Tuỳ chọn. Nếu chưa chọn, Chat AI mặc định tìm ngữ nghĩa.",
  },
  generate: {
    vi: "Sinh ngôn ngữ & hành động",
    en: "Generate",
    hint: "Cần model chat — tầng user nhìn thấy.",
  },
};

export const SCA_MODEL_CAPABILITIES = ["chat", "vision", "embedding", "rerank"] as const;
export type ScaModelCapability = (typeof SCA_MODEL_CAPABILITIES)[number];

export const SCA_PROVIDER_KINDS = ["openai_compatible", "anthropic", "google_vision"] as const;
export type ScaProviderKind = (typeof SCA_PROVIDER_KINDS)[number];

export const SCA_AUTH_STYLES = ["bearer", "api_key_header", "query"] as const;
export type ScaAuthStyle = (typeof SCA_AUTH_STYLES)[number];

export const SCA_CONTACT_SOURCES = ["internal", "pending", "external"] as const;
export type ScaContactSource = (typeof SCA_CONTACT_SOURCES)[number];

export const SCA_VISIBILITIES = ["private", "company"] as const;
export type ScaVisibility = (typeof SCA_VISIBILITIES)[number];

export const SCA_RELATION_TYPES = [
  "knows",
  "introduced",
  "same_company",
  "same_event",
  "reports_to",
  "partner",
  "classmate",
  "friend",
  "family",
  "colleague",
  "client",
  "vendor",
  "mentor",
] as const;
export type ScaRelationType = (typeof SCA_RELATION_TYPES)[number];

/** Hidden from the add/edit picker; kept so existing edges still label and color. */
export const SCA_RELATION_TYPES_HIDDEN_FROM_PICKER = ["partner", "vendor"] as const;

export const SCA_RELATION_COLOR: Record<ScaRelationType, string> = {
  knows: "#c026d3",
  introduced: "#0d9488",
  same_company: "#2563eb",
  same_event: "#d97706",
  reports_to: "#7c3aed",
  partner: "#16a34a",
  classmate: "#0ea5e9",
  friend: "#ec4899",
  family: "#f43f5e",
  colleague: "#4f46e5",
  client: "#f97316",
  vendor: "#84cc16",
  mentor: "#475569",
};

export const SCA_RELATION_FALLBACK_COLOR = "#9ca3af";

export function scaRelationColor(type: string): string {
  return SCA_RELATION_COLOR[type as ScaRelationType] ?? SCA_RELATION_FALLBACK_COLOR;
}

export const SCA_FILE_KINDS = ["namecard", "document", "image"] as const;
export type ScaFileKind = (typeof SCA_FILE_KINDS)[number];

export const SCA_INTERACTION_KINDS = ["call", "meet", "email", "message", "note", "created"] as const;
export type ScaInteractionKind = (typeof SCA_INTERACTION_KINDS)[number];

export const SCA_FOLLOW_UP_STATUSES = ["pending", "done", "cancelled"] as const;
export type ScaFollowUpStatus = (typeof SCA_FOLLOW_UP_STATUSES)[number];

export const SCA_INTEGRATION_PROVIDERS = [
  "google_contacts",
  "facebook",
  "zalo",
  "linkedin",
  "file_import",
] as const;
export type ScaIntegrationProvider = (typeof SCA_INTEGRATION_PROVIDERS)[number];

export const SCA_COMING_SOON_PROVIDERS = ["facebook", "zalo", "linkedin"] as const;
export type ScaComingSoonProvider = (typeof SCA_COMING_SOON_PROVIDERS)[number];

/** Preview sample size — full file is processed in the background. */
export const SCA_IMPORT_PREVIEW_ROWS = 100;
/** Soft body guard for legacy preview; signed uploads bypass this. */
export const SCA_IMPORT_UPLOAD_MAX_BYTES = 50 * 1024 * 1024;
export const SCA_IMPORT_UPLOAD_MAX_MB = SCA_IMPORT_UPLOAD_MAX_BYTES / (1024 * 1024);
export const SCA_IMPORTS_BUCKET = "sca-imports";

/** MIME types allowed on the `sca-imports` bucket — always send these, never the browser's guess. */
export function scaImportContentType(fileName: string): string {
  const ext = fileName.split(".").pop()?.toLowerCase() ?? "";
  if (ext === "vcf" || ext === "vcard") return "text/vcard";
  if (ext === "csv") return "text/csv";
  if (ext === "xlsx") return "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
  if (ext === "xls") return "application/vnd.ms-excel";
  return "application/octet-stream";
}
export const SCA_IMPORT_WORKER_CHUNK = 500;
export const SCA_IMPORT_WORKER_MAX_MS = 45_000;
/** Stay under Vercel’s default 30s so a large Google book cannot 504. */
export const SCA_GOOGLE_SYNC_MAX_MS = 15_000;
export const SCA_GOOGLE_SYNC_PAGE_SIZE = 40;
export const SCA_GOOGLE_PAGE_CURSOR_PREFIX = "sca_page:";

export const SCA_IMPORT_BATCH_STATUSES = [
  "pending_upload",
  "ready",
  "importing",
  "indexing",
  "paused",
  "completed",
  "failed",
] as const;
export type ScaImportBatchStatus = (typeof SCA_IMPORT_BATCH_STATUSES)[number];

export const SCA_IMPORT_FIELDS = [
  "full_name",
  "nickname",
  "job_title",
  "company",
  "industry",
  "expertise",
  "department",
  "phone",
  "phone_landline",
  "email",
  "address",
  "city",
  "region",
  "country",
  "nationality",
  "website",
  "zalo",
  "whatsapp",
  "linkedin",
  "facebook",
  "telegram",
  "birthday",
  "notes",
  "sectors",
  "skip",
] as const;
export type ScaImportField = (typeof SCA_IMPORT_FIELDS)[number];

export const SCA_FILES_BUCKET = "sca-files";
export const SCA_FILE_MAX_BYTES = 50 * 1024 * 1024;
export const SCA_FILE_MAX_MB = SCA_FILE_MAX_BYTES / 1024 / 1024;
/** Soft cap so a scan session cannot blow memory / OCR cost. */
export const SCAN_DOCUMENT_MAX_PAGES = 50;
/** Vision OCR only the first N image pages; remaining pages still go into the PDF. */
export const SCAN_DOCUMENT_OCR_MAX_PAGES = 8;
export const SCA_LOW_CONFIDENCE = 0.7;
export const SCA_EMBEDDING_DIMS = 1536;
/** Contacts per index tick — Gemini batchEmbedContents stays fast under the provider timeout. */
export const SCA_INDEX_BATCH = 16;
export const SCA_DEFAULT_TIMEOUT_MS = 45_000;

/** Official API-key pages, keyed by provider slug. */
export const SCA_PROVIDER_KEY_URLS: Record<string, { url: string; label: string }> = {
  openai: { url: "https://platform.openai.com/api-keys", label: "OpenAI API keys" },
  gemini: { url: "https://aistudio.google.com/api-keys", label: "Google AI Studio" },
  groq: { url: "https://console.groq.com/keys", label: "Groq Console" },
  anthropic: { url: "https://platform.claude.com/settings/keys", label: "Claude Console" },
  deepseek: { url: "https://platform.deepseek.com/api_keys", label: "DeepSeek API keys" },
  openrouter: { url: "https://openrouter.ai/settings/keys", label: "OpenRouter keys" },
  xai: { url: "https://console.x.ai/", label: "xAI Console" },
  google_vision: { url: "https://console.cloud.google.com/apis/credentials", label: "Google Cloud credentials" },
};

export function scaProviderKeyPage(slug: string): { url: string; label: string } | null {
  return SCA_PROVIDER_KEY_URLS[slug] ?? null;
}
