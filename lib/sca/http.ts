import { SUPABASE_ANON_KEY, SUPABASE_URL } from "../config";
import { supabase } from "../supabase";
import { scaApiPath } from "./apiPath";
import { ScaHttpError, scaErrorFromStatus } from "./httpError";

export { ScaHttpError };

/**
 * `fetch` for sca-api with the signed-in session. Takes the web URL (`/api/sca/…`) or the path after `/sca-api/`
 * and answers with a plain Response, so code copied from the web reads status and body the same way.
 */
export async function scaRequest(url: string, init: RequestInit = {}): Promise<Response> {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (!token) {
    await supabase.auth.signOut();
    return new Response(JSON.stringify({ error: "Phiên đăng nhập hết hạn. Đăng nhập lại rồi thử lại." }), {
      status: 401,
      headers: { "content-type": "application/json" },
    });
  }
  const headers = new Headers(init.headers);
  headers.set("Authorization", `Bearer ${token}`);
  headers.set("apikey", SUPABASE_ANON_KEY);
  // FormData must keep the multipart boundary the runtime writes.
  if (typeof init.body === "string" && !headers.has("content-type")) headers.set("content-type", "application/json");
  const response = await fetch(`${SUPABASE_URL}/functions/v1/sca-api/${scaApiPath(url)}`, { ...init, headers });
  if (response.status === 401) await supabase.auth.signOut();
  return response;
}

/** Same call, parsed: resolves to the JSON body, throws `ScaHttpError` with the server's message. */
export async function scaFetch(path: string, init: RequestInit = {}): Promise<unknown> {
  const response = await scaRequest(path, init);
  const body = (await response.json().catch(() => null)) as { error?: unknown } | null;
  if (!response.ok) throw scaErrorFromStatus(response.status, body);
  return body;
}
