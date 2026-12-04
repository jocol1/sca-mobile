export const LIBRARY_BUCKET = "sca-files";
export const LIBRARY_KINDS = ["file", "image", "link", "article", "note"] as const;
export type LibraryKind = (typeof LIBRARY_KINDS)[number];

export const LIBRARY_TAGS = ["work", "personal", "press", "photo", "legal", "other"] as const;
export type LibraryTag = (typeof LIBRARY_TAGS)[number];

export type ScaLibraryItem = {
  id: string;
  kind: LibraryKind;
  title: string;
  url: string;
  sourceName: string;
  storagePath: string | null;
  fileName: string;
  mime: string;
  sizeBytes: number;
  note: string;
  tags: LibraryTag[];
  capturedAt: string;
  pinned: boolean;
  useInAi: boolean;
  aiSummary: string;
  createdAt: string;
};

export type LibraryDraft = {
  kind: LibraryKind;
  title: string;
  url?: string;
  sourceName?: string;
  storagePath?: string | null;
  fileName?: string;
  mime?: string;
  sizeBytes?: number;
  note?: string;
  tags?: LibraryTag[];
  capturedAt?: string;
};

const KIND_SET = new Set<string>(LIBRARY_KINDS);
const TAG_SET = new Set<string>(LIBRARY_TAGS);

export function isLibraryKind(value: string): value is LibraryKind {
  return KIND_SET.has(value);
}

export function hostOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return "";
  }
}

/** Same page even if www / trailing slash / hash differ. */
export function normalizeLibraryUrl(url: string): string {
  const trimmed = url.trim();
  if (!trimmed) return "";
  try {
    const parsed = new URL(trimmed);
    parsed.hash = "";
    parsed.hostname = parsed.hostname.replace(/^www\./, "").toLowerCase();
    const path = parsed.pathname.replace(/\/+$/, "") || "/";
    return `${parsed.protocol}//${parsed.host}${path}${parsed.search}`.toLowerCase();
  } catch {
    return trimmed.toLowerCase();
  }
}

type LibraryDupInput = Pick<LibraryDraft, "kind" | "title" | "url" | "storagePath" | "fileName" | "sizeBytes" | "note">;

/** Same URL, file, or note already on this dossier. */
export function findLibraryDuplicate<T extends Pick<ScaLibraryItem, "url" | "storagePath" | "kind" | "title" | "fileName" | "sizeBytes" | "note">>(
  items: T[],
  draft: LibraryDupInput,
): T | undefined {
  const url = normalizeLibraryUrl(draft.url ?? "");
  const path = draft.storagePath ?? null;
  const title = draft.title.trim().toLowerCase();
  const note = (draft.note ?? "").trim();
  const fileName = (draft.fileName ?? "").trim().toLowerCase();
  const size = draft.sizeBytes ?? 0;
  return items.find((item) => {
    if (url && normalizeLibraryUrl(item.url) === url) return true;
    if (path && item.storagePath === path) return true;
    if ((draft.kind === "file" || draft.kind === "image") && fileName && item.kind === draft.kind && item.fileName.trim().toLowerCase() === fileName && item.sizeBytes === size) {
      return true;
    }
    return draft.kind === "note" && item.kind === "note" && item.title.trim().toLowerCase() === title && item.note.trim() === note;
  });
}

export function formatLibraryDate(iso: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  if (!match) return iso;
  return `${match[3]}/${match[2]}/${match[1]}`;
}

export function formatLibrarySize(bytes: number): string {
  if (bytes <= 0) return "";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function sortLibraryItems(items: ScaLibraryItem[]): ScaLibraryItem[] {
  return [...items].sort(
    (left, right) => Number(right.pinned) - Number(left.pinned) || right.capturedAt.localeCompare(left.capturedAt) || right.createdAt.localeCompare(left.createdAt),
  );
}

export function matchesLibraryFilter(item: ScaLibraryItem, query: string, kind: LibraryKind | ""): boolean {
  if (kind && item.kind !== kind) return false;
  const needle = query.trim().toLowerCase();
  if (!needle) return true;
  return [item.title, item.sourceName, item.note, item.url, item.fileName, item.aiSummary, item.tags.join(" ")].join(" ").toLowerCase().includes(needle);
}

function asTags(raw: unknown): LibraryTag[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter((item): item is LibraryTag => typeof item === "string" && TAG_SET.has(item));
}

export function readLibraryDraft(body: unknown): LibraryDraft {
  if (!body || typeof body !== "object") throw new Error("Thiếu dữ liệu tài liệu.");
  const row = body as Record<string, unknown>;
  const kind = typeof row.kind === "string" ? row.kind : "";
  if (!isLibraryKind(kind)) throw new Error("Loại tài liệu không hợp lệ.");
  const title = typeof row.title === "string" ? row.title.trim() : "";
  if (!title) throw new Error("Cần tiêu đề.");
  const url = typeof row.url === "string" ? row.url.trim() : "";
  if ((kind === "link" || kind === "article") && !/^https?:\/\//i.test(url)) throw new Error("Cần đường dẫn http(s).");
  if ((kind === "file" || kind === "image") && typeof row.storagePath !== "string") throw new Error("Chưa có file.");
  return {
    kind,
    title: title.slice(0, 200),
    url: url.slice(0, 2000),
    sourceName: (typeof row.sourceName === "string" ? row.sourceName : "").trim().slice(0, 120),
    storagePath: typeof row.storagePath === "string" ? row.storagePath : null,
    fileName: (typeof row.fileName === "string" ? row.fileName : "").trim().slice(0, 240),
    mime: (typeof row.mime === "string" ? row.mime : "").trim().slice(0, 120),
    sizeBytes: Math.max(0, Math.min(50 * 1024 * 1024, Number(row.sizeBytes) || 0)),
    note: (typeof row.note === "string" ? row.note : "").trim().slice(0, 2000),
    tags: asTags(row.tags),
    capturedAt: typeof row.capturedAt === "string" && /^\d{4}-\d{2}-\d{2}$/.test(row.capturedAt) ? row.capturedAt : undefined,
  };
}

export function readLibraryPatch(body: unknown): Partial<Pick<ScaLibraryItem, "title" | "note" | "tags" | "pinned" | "useInAi" | "sourceName" | "url" | "capturedAt">> {
  if (!body || typeof body !== "object") throw new Error("Thiếu dữ liệu tài liệu.");
  const row = body as Record<string, unknown>;
  const patch: ReturnType<typeof readLibraryPatch> = {};
  if (typeof row.title === "string") {
    const title = row.title.trim();
    if (!title) throw new Error("Cần tiêu đề.");
    patch.title = title.slice(0, 200);
  }
  if (typeof row.url === "string") {
    const url = row.url.trim();
    if (!/^https?:\/\//i.test(url)) throw new Error("Cần đường dẫn http(s).");
    patch.url = url.slice(0, 2000);
  }
  if (typeof row.capturedAt === "string") {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(row.capturedAt)) throw new Error("Ngày không hợp lệ.");
    patch.capturedAt = row.capturedAt;
  }
  if (typeof row.note === "string") patch.note = row.note.trim().slice(0, 2000);
  if (typeof row.sourceName === "string") patch.sourceName = row.sourceName.trim().slice(0, 120);
  if (Array.isArray(row.tags)) patch.tags = asTags(row.tags);
  if (typeof row.pinned === "boolean") patch.pinned = row.pinned;
  if (typeof row.useInAi === "boolean") patch.useInAi = row.useInAi;
  return patch;
}
