import { supabase } from "./supabase";
import { editFieldAt } from "./sca/core/inlineEdit";
import { dossierHeadline } from "./sca/core/person";
import { hasRequiredIdentity as coreHasRequiredIdentity } from "./sca/fieldInput";
import type { ScaFieldKey } from "./sca/types";
import { asCoreDossier, asCoreFields, type
  ScaDashboardStats,
  ScaDossier,
  ScaDraftField,
  ScaMeeting,
  ScaMeetingStatus,
  ScaMessage,
  ScaMessageDirection,
  ScaSavedField,
  ScaStage,
  ScaThread,
  ScaUserSettings,
} from "./types";

const MEETING_COLUMNS =
  "id, dossier_id, title, notes, starts_at, ends_at, location, status, all_day, sca_dossiers(display_name)";
const THREAD_COLUMNS =
  "id, dossier_id, title, updated_at, last_body, last_at, sca_dossiers(display_name)";

function mapMeeting(row: Record<string, unknown>): ScaMeeting {
  const dossier = row.sca_dossiers as { display_name?: string } | null;
  const statusRaw = String(row.status ?? "planned");
  const status: ScaMeetingStatus =
    statusRaw === "done" || statusRaw === "cancelled" ? statusRaw : "planned";
  return {
    id: String(row.id),
    dossierId: (row.dossier_id as string | null) ?? null,
    dossierName: dossier?.display_name ?? null,
    title: String(row.title ?? ""),
    notes: String(row.notes ?? ""),
    startsAt: String(row.starts_at),
    endsAt: (row.ends_at as string | null) ?? null,
    location: String(row.location ?? ""),
    status,
    allDay: row.all_day === true,
  };
}

function mapThread(row: Record<string, unknown>): ScaThread {
  const dossier = row.sca_dossiers as { display_name?: string } | null;
  return {
    id: String(row.id),
    dossierId: (row.dossier_id as string | null) ?? null,
    dossierName: dossier?.display_name ?? null,
    title: String(row.title ?? "Hội thoại"),
    updatedAt: String(row.updated_at),
    preview: String(row.last_body ?? ""),
    lastAt: (row.last_at as string | null) ?? null,
  };
}

const COLUMNS =
  "id, display_name, source_text, fields, created_at, archived_at, is_favorite, pinned_at, stage";

type Row = {
  id: string;
  display_name: string;
  source_text: string;
  fields: ScaSavedField[] | null;
  created_at: string;
  archived_at: string | null;
  is_favorite: boolean | null;
  pinned_at: string | null;
  stage?: string | null;
};

function mapRow(row: Row): ScaDossier {
  const stage: ScaStage = row.stage === "source" ? "source" : "smart";
  return {
    id: row.id,
    displayName: row.display_name,
    sourceText: row.source_text,
    fields: Array.isArray(row.fields) ? row.fields : [],
    createdAt: row.created_at,
    archivedAt: row.archived_at,
    isFavorite: row.is_favorite === true,
    pinnedAt: row.pinned_at,
    stage,
  };
}

async function ownerId(): Promise<string> {
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) throw new Error("Chưa đăng nhập.");
  return data.user.id;
}

export async function listDossiers(stage: ScaStage = "smart"): Promise<ScaDossier[]> {
  const { data, error } = await supabase
    .from("sca_dossiers")
    .select(COLUMNS)
    .eq("stage", stage)
    .is("archived_at", null)
    .order("created_at", { ascending: false });
  if (error) throw new Error("Không tải được hồ sơ đã lưu.");
  return (data ?? []).map((row) => mapRow(row as Row));
}

export async function getDossier(id: string): Promise<ScaDossier | null> {
  const { data, error } = await supabase.from("sca_dossiers").select(COLUMNS).eq("id", id).maybeSingle();
  if (error) throw new Error("Không tải được liên hệ.");
  return data ? mapRow(data as Row) : null;
}

export async function saveDossier(input: {
  id?: string;
  sourceText: string;
  fields: ScaSavedField[];
  stage?: ScaStage;
}): Promise<ScaDossier> {
  if (!hasRequiredIdentity(input.fields)) throw new Error("Cần bí danh hoặc tên rồi mới lưu.");
  const userId = await ownerId();
  const displayName = dossierHeadline(asCoreDossier({
    id: input.id ?? "",
    displayName: "",
    sourceText: input.sourceText,
    fields: input.fields,
    createdAt: "",
  }));
  const payload = {
    owner_id: userId,
    display_name: displayName || "Hồ sơ",
    source_text: input.sourceText,
    fields: input.fields,
    stage: input.stage ?? "smart",
  };
  const query = input.id
    ? supabase.from("sca_dossiers").update(payload).eq("id", input.id)
    : supabase.from("sca_dossiers").insert(payload);
  const { data, error } = await query.select(COLUMNS).single();
  if (error || !data) throw new Error("Không lưu được hồ sơ.");
  return mapRow(data as Row);
}

export async function setDossierStage(id: string, stage: ScaStage): Promise<void> {
  const { error } = await supabase.from("sca_dossiers").update({ stage }).eq("id", id);
  if (error) throw new Error("Không đổi được trạng thái hồ sơ.");
}

export async function archiveDossier(id: string): Promise<void> {
  const { error } = await supabase
    .from("sca_dossiers")
    .update({ archived_at: new Date().toISOString() })
    .eq("id", id);
  if (error) throw new Error("Không ẩn được hồ sơ trùng.");
}

/** Giữ keep, gộp field thiếu từ drop, rồi archive drop. */
export async function mergeDossiers(keep: ScaDossier, drop: ScaDossier): Promise<ScaDossier> {
  const keys = new Set(keep.fields.map((f) => f.key));
  const mergedFields = [
    ...keep.fields,
    ...drop.fields.filter((f) => f.value.trim() && !keys.has(f.key)),
  ];
  const saved = await saveDossier({
    id: keep.id,
    sourceText: keep.sourceText || drop.sourceText,
    fields: mergedFields,
    stage: keep.stage,
  });
  await archiveDossier(drop.id);
  return saved;
}

export async function setFavorite(id: string, favorite: boolean): Promise<void> {
  const { error } = await supabase.from("sca_dossiers").update({ is_favorite: favorite }).eq("id", id);
  if (error) throw new Error("Không đổi được yêu thích.");
}

export async function setPinned(id: string, pinned: boolean): Promise<void> {
  const { error } = await supabase
    .from("sca_dossiers")
    .update({ pinned_at: pinned ? new Date().toISOString() : null })
    .eq("id", id);
  if (error) throw new Error("Không ghim được hồ sơ.");
}

export async function extractFields(text: string): Promise<ScaDraftField[]> {
  const { data, error } = await supabase.functions.invoke("ai-extract", { body: { text } });
  if (error) throw new Error(error.message || "Không gọi được AI.");
  if (data?.error) throw new Error(String(data.error));
  const fields = Array.isArray(data?.fields) ? (data.fields as ScaDraftField[]) : [];
  if (!fields.length) throw new Error("AI chưa tách được trường nào. Viết rõ tên và thông tin rồi thử lại.");
  return fields;
}

export async function askChatAi(input: {
  question: string;
  context?: string;
  dossierName?: string;
}): Promise<{ answer: string; fields: ScaDraftField[] }> {
  const { data, error } = await supabase.functions.invoke("ai-chat", {
    body: {
      question: input.question,
      context: input.context ?? "",
      dossierName: input.dossierName ?? "",
    },
  });
  if (error) throw new Error(error.message || "Không gọi được Chat AI.");
  if (data?.error) throw new Error(String(data.error));
  return {
    answer: String(data?.answer ?? "").trim() || "Chưa có câu trả lời.",
    fields: Array.isArray(data?.fields) ? (data.fields as ScaDraftField[]) : [],
  };
}

export async function scanCardToDraft(
  uriOrBase64?: string,
  mimeType?: string,
  _name?: string,
): Promise<Record<string, string | undefined>> {
  if (!uriOrBase64) throw new Error("Chưa có ảnh để đọc.");
  const { extractFromImage, readUriAsBase64 } = await import("./sourceHub");
  const looksBase64 = !uriOrBase64.startsWith("file:") && !uriOrBase64.startsWith("content:") && !uriOrBase64.startsWith("http");
  const base64 = looksBase64 ? uriOrBase64.replace(/^data:[^;]+;base64,/, "") : await readUriAsBase64(uriOrBase64);
  const fields = await extractFromImage({ base64, mimeType: mimeType || "image/jpeg" });
  const draft: Record<string, string | undefined> = {};
  for (const field of fields) {
    if (!field.value.trim()) continue;
    draft[field.key] = field.value.trim();
  }
  if (!Object.keys(draft).length) throw new Error("AI chưa đọc được liên hệ từ ảnh.");
  return draft;
}

export async function getDashboardStats(): Promise<ScaDashboardStats> {
  const since = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();
  const dayStart = new Date();
  dayStart.setHours(0, 0, 0, 0);
  const dayEnd = new Date();
  dayEnd.setHours(23, 59, 59, 999);

  const [smart, source, recent, meetings, threads] = await Promise.all([
    supabase.from("sca_dossiers").select("id, fields").eq("stage", "smart").is("archived_at", null),
    supabase.from("sca_dossiers").select("id", { count: "exact", head: true }).eq("stage", "source").is("archived_at", null),
    supabase
      .from("sca_dossiers")
      .select("id", { count: "exact", head: true })
      .gte("created_at", since)
      .is("archived_at", null),
    supabase
      .from("sca_meetings")
      .select("id", { count: "exact", head: true })
      .gte("starts_at", dayStart.toISOString())
      .lte("starts_at", dayEnd.toISOString()),
    supabase.from("sca_threads").select("id", { count: "exact", head: true }),
  ]);

  if (smart.error) throw new Error("Không tải được dashboard.");
  const smartRows = (smart.data ?? []) as { fields: ScaSavedField[] | null }[];
  const missingPhone = smartRows.filter((row) => {
    const fields = Array.isArray(row.fields) ? row.fields : [];
    return !fields.some((f) => f.key === "phone" && String(f.value || "").trim());
  }).length;

  const [upcoming, todayList] = await Promise.all([
    listMeetings({ filter: "upcoming", limit: 5 }),
    listMeetings({ filter: "all", limit: 40 }),
  ]);
  const dayStartMs = dayStart.getTime();
  const dayEndMs = dayEnd.getTime();
  const todayMeetings = todayList
    .filter((m) => {
      const t = Date.parse(m.startsAt);
      return t >= dayStartMs && t <= dayEndMs && m.status !== "cancelled";
    })
    .sort((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt));

  const needPrep = smartRows.filter((row) => {
    const fields = Array.isArray(row.fields) ? row.fields : [];
    const hasCounsel = fields.some(
      (f) =>
        (f.key === "counsel" || f.key === "counsel_ask" || f.key === "counsel_move") &&
        String(f.value || "").trim(),
    );
    return !hasCounsel;
  }).length;

  return {
    totalSmart: smartRows.length,
    totalSource: source.count ?? 0,
    new7d: recent.count ?? 0,
    missingPhone,
    meetingsToday: meetings.count ?? 0,
    openThreads: threads.count ?? 0,
    upcomingMeetings: upcoming,
    todayMeetings,
    needPrep,
  };
}

export function hasRequiredIdentity(fields: ScaSavedField[]): boolean {
  return coreHasRequiredIdentity(asCoreFields(fields));
}

/** Replace or append each key via the web inline editor (`editFieldAt`). */
export function writeFields<T extends { key: string; value: string }>(existing: ScaSavedField[], updates: readonly T[]): ScaSavedField[] {
  let next = asCoreFields(existing);
  for (const field of updates) {
    const index = next.findIndex((row) => row.key === field.key);
    if (index < 0 && !field.value.trim()) continue;
    next = editFieldAt(next, { key: field.key as ScaFieldKey, index: index >= 0 ? index : null }, field.value);
  }
  return next as unknown as ScaSavedField[];
}

export function fieldsFromValues(values: Partial<Record<string, string>>): ScaSavedField[] {
  return writeFields(
    [],
    Object.entries(values)
      .filter((entry): entry is [string, string] => Boolean(entry[1]?.trim()))
      .map(([key, value]) => ({ key, value })),
  );
}

export async function listMeetings(opts?: {
  filter?: "all" | "upcoming" | "past";
  limit?: number;
}): Promise<ScaMeeting[]> {
  const filter = opts?.filter ?? "all";
  const now = new Date().toISOString();
  let query = supabase.from("sca_meetings").select(MEETING_COLUMNS).order("starts_at", {
    ascending: filter !== "past",
  });
  if (filter === "upcoming") {
    query = query.gte("starts_at", now).neq("status", "cancelled");
  } else if (filter === "past") {
    query = query.lt("starts_at", now);
  }
  if (opts?.limit) query = query.limit(opts.limit);
  const { data, error } = await query;
  if (error) throw new Error("Không tải được lịch gặp.");
  return (data ?? []).map((row) => mapMeeting(row as Record<string, unknown>));
}

export async function createMeeting(input: {
  title: string;
  startsAt: string;
  endsAt?: string | null;
  location?: string;
  notes?: string;
  dossierId?: string | null;
  status?: ScaMeetingStatus;
  allDay?: boolean;
}): Promise<ScaMeeting> {
  const userId = await ownerId();
  const { data, error } = await supabase
    .from("sca_meetings")
    .insert({
      owner_id: userId,
      title: input.title.trim() || "Cuộc hẹn",
      starts_at: input.startsAt,
      ends_at: input.endsAt ?? null,
      location: input.location?.trim() ?? "",
      notes: input.notes?.trim() ?? "",
      dossier_id: input.dossierId ?? null,
      status: input.status ?? "planned",
      all_day: input.allDay === true,
    })
    .select(MEETING_COLUMNS)
    .single();
  if (error || !data) throw new Error("Không tạo được cuộc hẹn.");
  return mapMeeting(data as Record<string, unknown>);
}

export async function updateMeeting(
  id: string,
  patch: Partial<{
    title: string;
    startsAt: string;
    endsAt: string | null;
    location: string;
    notes: string;
    dossierId: string | null;
    status: ScaMeetingStatus;
    allDay: boolean;
  }>,
): Promise<ScaMeeting> {
  const payload: Record<string, unknown> = {};
  if (patch.title !== undefined) payload.title = patch.title.trim() || "Cuộc hẹn";
  if (patch.startsAt !== undefined) payload.starts_at = patch.startsAt;
  if (patch.endsAt !== undefined) payload.ends_at = patch.endsAt;
  if (patch.location !== undefined) payload.location = patch.location.trim();
  if (patch.notes !== undefined) payload.notes = patch.notes.trim();
  if (patch.dossierId !== undefined) payload.dossier_id = patch.dossierId;
  if (patch.status !== undefined) payload.status = patch.status;
  if (patch.allDay !== undefined) payload.all_day = patch.allDay;
  const { data, error } = await supabase.from("sca_meetings").update(payload).eq("id", id).select(MEETING_COLUMNS).single();
  if (error || !data) throw new Error("Không cập nhật được cuộc hẹn.");
  return mapMeeting(data as Record<string, unknown>);
}

export async function deleteMeeting(id: string): Promise<void> {
  const { error } = await supabase.from("sca_meetings").delete().eq("id", id);
  if (error) throw new Error("Không xóa được cuộc hẹn.");
}

export async function listThreads(): Promise<ScaThread[]> {
  const { data, error } = await supabase.from("sca_threads").select(THREAD_COLUMNS).order("updated_at", { ascending: false });
  if (error) throw new Error("Không tải được tin nhắn.");
  return (data ?? []).map((row) => mapThread(row as Record<string, unknown>));
}

export async function createThread(input: { title: string; dossierId?: string | null }): Promise<ScaThread> {
  const userId = await ownerId();
  const { data, error } = await supabase
    .from("sca_threads")
    .insert({
      owner_id: userId,
      title: input.title.trim() || "Hội thoại",
      dossier_id: input.dossierId ?? null,
    })
    .select(THREAD_COLUMNS)
    .single();
  if (error || !data) throw new Error("Không tạo được hội thoại.");
  return mapThread(data as Record<string, unknown>);
}

/** Mở DM đã có theo dossier, hoặc tạo mới (1 Smart Contact = 1 room). */
export async function openDmForDossier(input: { dossierId: string; title: string }): Promise<ScaThread> {
  const userId = await ownerId();
  const { data: existing, error: findError } = await supabase
    .from("sca_threads")
    .select(THREAD_COLUMNS)
    .eq("owner_id", userId)
    .eq("dossier_id", input.dossierId)
    .order("updated_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (findError) throw new Error("Không mở được hội thoại.");
  if (existing) return mapThread(existing as Record<string, unknown>);
  return createThread({ title: input.title, dossierId: input.dossierId });
}

export async function deleteThread(id: string): Promise<void> {
  const { error } = await supabase.from("sca_threads").delete().eq("id", id);
  if (error) throw new Error("Không xóa được hội thoại.");
}

export async function listMessages(threadId: string): Promise<ScaMessage[]> {
  const { data, error } = await supabase
    .from("sca_messages")
    .select("id, thread_id, body, created_at, direction")
    .eq("thread_id", threadId)
    .order("created_at", { ascending: true });
  if (error) throw new Error("Không tải được tin nhắn.");
  return (data ?? []).map((row) => ({
    id: row.id as string,
    threadId: row.thread_id as string,
    body: String(row.body ?? ""),
    createdAt: String(row.created_at),
    direction: row.direction === "in" ? "in" : "out",
  }));
}

export async function sendMessage(
  threadId: string,
  body: string,
  direction: ScaMessageDirection = "out",
): Promise<ScaMessage> {
  const text = body.trim();
  if (!text) throw new Error("Nhập nội dung tin nhắn.");
  const userId = await ownerId();
  const { data, error } = await supabase
    .from("sca_messages")
    .insert({ owner_id: userId, thread_id: threadId, body: text, direction })
    .select("id, thread_id, body, created_at, direction")
    .single();
  if (error || !data) throw new Error("Không gửi được tin nhắn.");
  return {
    id: data.id as string,
    threadId: data.thread_id as string,
    body: String(data.body ?? ""),
    createdAt: String(data.created_at),
    direction: data.direction === "in" ? "in" : "out",
  };
}

export async function getUserSettings(): Promise<ScaUserSettings> {
  const userId = await ownerId();
  const { data, error } = await supabase
    .from("sca_user_settings")
    .select("language, reminders_enabled")
    .eq("user_id", userId)
    .maybeSingle();
  if (error) throw new Error("Không tải được cài đặt.");
  return {
    language: String(data?.language ?? "vi"),
    remindersEnabled: data?.reminders_enabled !== false,
  };
}

export async function saveUserSettings(patch: Partial<ScaUserSettings>): Promise<ScaUserSettings> {
  const userId = await ownerId();
  const current = await getUserSettings();
  const next = {
    language: patch.language ?? current.language,
    reminders_enabled: patch.remindersEnabled ?? current.remindersEnabled,
  };
  const { data, error } = await supabase
    .from("sca_user_settings")
    .upsert({ user_id: userId, ...next, updated_at: new Date().toISOString() })
    .select("language, reminders_enabled")
    .single();
  if (error || !data) throw new Error("Không lưu được cài đặt.");
  return {
    language: String(data.language ?? "vi"),
    remindersEnabled: data.reminders_enabled !== false,
  };
}
