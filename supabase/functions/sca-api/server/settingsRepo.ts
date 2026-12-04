import type { SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";

const LANGS = ["vi", "en", "zh", "ja", "ko", "th", "fr"] as const;

export type ScaUserSettings = {
  language: string;
  follow_up_reminders: boolean;
  birthday_reminders: boolean;
  default_view: "list" | "grid";
};

const DEFAULTS: ScaUserSettings = {
  language: "vi",
  follow_up_reminders: true,
  birthday_reminders: true,
  default_view: "list",
};

function asSettings(raw: unknown): ScaUserSettings {
  const row = (raw ?? {}) as { language?: string; reminders_enabled?: boolean; birthday_reminders?: boolean; default_view?: string };
  return {
    language: (LANGS as readonly string[]).includes(row.language ?? "") ? row.language! : "vi",
    follow_up_reminders: row.reminders_enabled !== false,
    birthday_reminders: row.birthday_reminders !== false,
    default_view: row.default_view === "grid" ? "grid" : "list",
  };
}

export async function getScaSettings(client: SupabaseClient, userId: string): Promise<ScaUserSettings> {
  const { data, error } = await client
    .from("sca_user_settings")
    .select("language, reminders_enabled, birthday_reminders, default_view")
    .eq("user_id", userId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) return { ...DEFAULTS };
  return asSettings(data);
}

export async function saveScaSettings(client: SupabaseClient, userId: string, patch: Partial<ScaUserSettings>): Promise<ScaUserSettings> {
  const current = await getScaSettings(client, userId);
  const next = { ...current, ...patch };
  if (!(LANGS as readonly string[]).includes(next.language)) next.language = "vi";
  if (next.default_view !== "grid") next.default_view = "list";
  const { error } = await client.from("sca_user_settings").upsert({
    user_id: userId,
    language: next.language,
    reminders_enabled: next.follow_up_reminders,
    birthday_reminders: next.birthday_reminders,
    default_view: next.default_view,
    updated_at: new Date().toISOString(),
  } as never);
  if (error) throw new Error(error.message);
  return next;
}
