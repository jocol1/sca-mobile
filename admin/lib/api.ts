import { supabase } from "./supabase";

async function invoke<T>(name: string, body?: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.functions.invoke(name, body ? { body } : { body: { action: "list" } });
  if (error) {
    let detail = error.message;
    const ctx = (error as { context?: Response }).context;
    if (ctx) {
      try {
        const payload = await ctx.clone().json();
        if (payload?.error) detail = String(payload.error);
      } catch {
        /* keep generic message */
      }
    }
    throw new Error(detail);
  }
  if (data?.error) throw new Error(String(data.error));
  return data as T;
}

export type Stats = {
  users: number;
  dossiers: number;
  aiCalls7d: number;
  aiOk7d: number;
  extractProvider: string;
  providers: { id: string; enabled: boolean; model: string; api_key_last4: string | null }[];
  recentUsage: {
    id: string;
    ok: boolean;
    provider: string;
    created_at: string;
    error?: string | null;
  }[];
};

export type Profile = {
  id: string;
  email: string;
  display_name: string;
  phone?: string | null;
  role: "user" | "admin";
  disabled_at: string | null;
  created_at: string;
};

export type Provider = {
  id: "openai" | "gemini" | "anthropic";
  enabled: boolean;
  model: string;
  base_url: string;
  api_key_last4: string | null;
  updated_at?: string;
};

export const adminApi = {
  stats: () => invoke<Stats>("admin-stats"),
  users: () => invoke<{ users: Profile[] }>("admin-users"),
  createUser: (input: { email: string; password: string; display_name?: string; role?: string }) =>
    invoke<{ ok: boolean }>("admin-users", { action: "create", ...input }),
  setPassword: (id: string, password: string) =>
    invoke<{ ok: boolean }>("admin-users", { action: "setPassword", id, password }),
  setRole: (id: string, role: "user" | "admin") => invoke<{ ok: boolean }>("admin-users", { action: "setRole", id, role }),
  setDisabled: (id: string, disabled: boolean) =>
    invoke<{ ok: boolean }>("admin-users", { action: "setDisabled", id, disabled }),
  providers: () => invoke<{ providers: Provider[]; extractProvider: string }>("admin-ai-providers"),
  saveProvider: (input: {
    id: string;
    enabled: boolean;
    model: string;
    base_url: string;
    api_key?: string;
  }) => invoke<{ ok: boolean }>("admin-ai-providers", { action: "save", ...input }),
  setExtractProvider: (id: string) =>
    invoke<{ ok: boolean }>("admin-ai-providers", { action: "setExtractProvider", id }),
  testProvider: (input: { id: string; model?: string; base_url?: string; api_key?: string }) =>
    invoke<{ ok: boolean; sample: string }>("admin-ai-providers", { action: "test", ...input }),
};
