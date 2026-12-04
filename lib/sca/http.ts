import { SUPABASE_ANON_KEY, SUPABASE_URL } from "../config";
import { supabase } from "../supabase";
import { ScaHttpError, scaErrorFromStatus } from "./httpError";

export { ScaHttpError };

/** Call sca-api with the signed-in session. `path` is the part after `/sca-api/`. */
export async function scaFetch(path: string, init: RequestInit = {}): Promise<unknown> {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (!token) {
    await supabase.auth.signOut();
    throw new ScaHttpError("Phiên đăng nhập hết hạn. Đăng nhập lại rồi thử lại.", 401);
  }
  const headers = new Headers(init.headers);
  headers.set("Authorization", `Bearer ${token}`);
  headers.set("apikey", SUPABASE_ANON_KEY);
  if (init.body && !headers.has("content-type")) headers.set("content-type", "application/json");
  const response = await fetch(`${SUPABASE_URL}/functions/v1/sca-api/${path.replace(/^\//, "")}`, { ...init, headers });
  const body = (await response.json().catch(() => null)) as { error?: unknown } | null;
  if (response.status === 401) await supabase.auth.signOut();
  if (!response.ok) throw scaErrorFromStatus(response.status, body);
  return body;
}
