import type { SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";
import { decryptSecret, encryptSecret } from "../../_shared/crypto.ts";
import { fromSca } from "./untyped.ts";

const TOKEN_URL = "https://oauth2.googleapis.com/token";
const AUTH_URL = "https://accounts.google.com/o/oauth2/v2/auth";
const USERINFO_URL = "https://www.googleapis.com/oauth2/v3/userinfo";
/** Google's refusal in words the user can act on (the raw "People API list failed" said nothing). */
export async function peopleErrorText(response: Response): Promise<string> {
  const body = (await response.json().catch(() => null)) as
    | { error?: { status?: string; message?: string; details?: Array<{ reason?: string }> } }
    | null;
  const reason = body?.error?.details?.find((item) => item.reason)?.reason ?? "";
  const status = body?.error?.status ?? "";
  if (reason === "SERVICE_DISABLED" || reason === "ACCESS_NOT_CONFIGURED") {
    return "Google Cloud chưa bật People API cho project này. Bật People API rồi đợi vài phút và đồng bộ lại.";
  }
  if (reason === "ACCESS_TOKEN_SCOPE_INSUFFICIENT" || status === "PERMISSION_DENIED") {
    return "Chưa cho phép xem danh bạ Google. Ngắt kết nối, kết nối lại và tick quyền xem danh bạ.";
  }
  if (response.status === 401) return "Phiên Google đã hết hạn. Ngắt kết nối rồi kết nối lại.";
  return `Google từ chối đọc danh bạ (${response.status}${status ? ` ${status}` : ""}).`;
}

const PEOPLE_URL = "https://people.googleapis.com/v1/people/me/connections";
const SCOPES = ["https://www.googleapis.com/auth/contacts.readonly", "openid", "email", "profile"];
/** People API allows up to 1000 per page; MAX_PAGES caps one sync at 5000 contacts. */
const PAGE_SIZE = 1000;
const MAX_PAGES = 5;
const INSERT_CHUNK = 500;

/** Same person from the same Google account: name + phone digits + email, case-insensitive. */
export function googleContactKey(row: { full_name?: string | null; phone?: string | null; email?: string | null }): string {
  const name = (row.full_name ?? "").trim().toLowerCase();
  const phone = (row.phone ?? "").replace(/\D/g, "");
  const email = (row.email ?? "").trim().toLowerCase();
  return `${name}|${phone}|${email}`;
}

type GoogleRow = {
  id: string;
  google_sub: string | null;
  google_email: string | null;
  access_token_ciphertext: string | null;
  refresh_token_ciphertext: string | null;
  token_expires_at: string | null;
  sync_token: string | null;
};

function clientId(): string {
  const id = Deno.env.get("GOOGLE_CLIENT_ID")?.trim() || Deno.env.get("EXPO_PUBLIC_GOOGLE_CLIENT_ID")?.trim();
  if (!id) throw new Error("GOOGLE_CLIENT_ID is not configured");
  return id;
}

function clientSecret(): string {
  const secret = Deno.env.get("GOOGLE_CLIENT_SECRET")?.trim();
  if (!secret) throw new Error("GOOGLE_CLIENT_SECRET is not configured");
  return secret;
}

export function buildGoogleAuthUrl(origin: string, state?: string): string {
  const redirect = `${origin.replace(/\/$/, "")}/sai/integrations/google/callback`;
  const params = new URLSearchParams({
    client_id: clientId(),
    redirect_uri: redirect,
    response_type: "code",
    scope: SCOPES.join(" "),
    access_type: "offline",
    prompt: "select_account consent",
  });
  if (state) params.set("state", state);
  return `${AUTH_URL}?${params.toString()}`;
}

async function tokenRequest(body: URLSearchParams): Promise<{ access_token: string; refresh_token?: string; expires_in: number }> {
  const response = await fetch(TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body,
  });
  const json = (await response.json().catch(() => null)) as { access_token?: string; refresh_token?: string; expires_in?: number; error_description?: string } | null;
  if (!response.ok || !json?.access_token) throw new Error(json?.error_description || "Google token thất bại.");
  return { access_token: json.access_token, refresh_token: json.refresh_token, expires_in: json.expires_in ?? 3600 };
}

export async function connectGoogleCode(
  client: SupabaseClient,
  ownerId: string,
  code: string,
  origin: string,
): Promise<{ id: string; email: string }> {
  const redirect = `${origin.replace(/\/$/, "")}/sai/integrations/google/callback`;
  const token = await tokenRequest(new URLSearchParams({
    client_id: clientId(),
    client_secret: clientSecret(),
    code,
    grant_type: "authorization_code",
    redirect_uri: redirect,
  }));
  const infoRes = await fetch(USERINFO_URL, { headers: { Authorization: `Bearer ${token.access_token}` } });
  if (!infoRes.ok) throw new Error("Không đọc được tài khoản Google.");
  const info = (await infoRes.json()) as { sub?: string; email?: string };
  if (!info.sub || !info.email) throw new Error("Thiếu định danh Google.");
  const accessCipher = await encryptSecret(token.access_token);
  const refreshCipher = token.refresh_token ? await encryptSecret(token.refresh_token) : null;
  const expires = new Date(Date.now() + token.expires_in * 1000).toISOString();
  const existing = await fromSca(client, "sca_integrations")
    .select("id")
    .eq("owner_id", ownerId)
    .eq("provider", "google_contacts")
    .eq("google_sub", info.sub)
    .maybeSingle();
  if (existing.error) throw new Error(existing.error.message);
  const payload = {
    google_email: info.email,
    access_token_ciphertext: accessCipher,
    refresh_token_ciphertext: refreshCipher,
    token_expires_at: expires,
    status: "connected",
  };
  const saved = (existing.data
    ? await fromSca(client, "sca_integrations").update(payload as never).eq("id", (existing.data as { id: string }).id).select("id").single()
    : await fromSca(client, "sca_integrations").insert({
      owner_id: ownerId,
      provider: "google_contacts",
      google_sub: info.sub,
      ...payload,
    } as never).select("id").single()) as { data: { id: string } | null; error: { message: string } | null };
  if (saved.error || !saved.data) throw new Error(saved.error?.message ?? "Không lưu được kết nối Google.");
  const account = await fromSca(client, "sca_google_accounts").select("id").eq("owner_id", ownerId).eq("email", info.email).maybeSingle();
  const accountPayload = {
    access_token_ciphertext: accessCipher,
    refresh_token_ciphertext: refreshCipher,
    expires_at: expires,
  };
  if (account.data) {
    await fromSca(client, "sca_google_accounts").update(accountPayload as never).eq("id", (account.data as { id: string }).id);
  } else {
    await fromSca(client, "sca_google_accounts").insert({ owner_id: ownerId, email: info.email, ...accountPayload } as never);
  }
  return { id: saved.data.id, email: info.email };
}

async function accessToken(client: SupabaseClient, ownerId: string, row: GoogleRow): Promise<string> {
  if (!row.refresh_token_ciphertext) throw new Error("Chưa kết nối Google Contacts");
  const refresh = await decryptSecret(row.refresh_token_ciphertext);
  const expires = row.token_expires_at ? new Date(row.token_expires_at).getTime() : 0;
  if (row.access_token_ciphertext && expires > Date.now() + 60_000) return decryptSecret(row.access_token_ciphertext);
  const next = await tokenRequest(new URLSearchParams({
    grant_type: "refresh_token",
    client_id: clientId(),
    client_secret: clientSecret(),
    refresh_token: refresh,
  }));
  const accessCipher = await encryptSecret(next.access_token);
  const refreshCipher = next.refresh_token ? await encryptSecret(next.refresh_token) : row.refresh_token_ciphertext;
  await fromSca(client, "sca_integrations")
    .update({
      access_token_ciphertext: accessCipher,
      refresh_token_ciphertext: refreshCipher,
      token_expires_at: new Date(Date.now() + next.expires_in * 1000).toISOString(),
    } as never)
    .eq("id", row.id)
    .eq("owner_id", ownerId);
  return next.access_token;
}

function personName(person: { names?: Array<{ displayName?: string; givenName?: string; familyName?: string; metadata?: { primary?: boolean } }> }): string | null {
  const names = person.names ?? [];
  const name = names.find((item) => item.metadata?.primary) ?? names[0];
  const full = name?.displayName?.trim() || [name?.givenName, name?.familyName].filter(Boolean).join(" ").trim();
  return full || null;
}

export async function syncGoogleContacts(
  client: SupabaseClient,
  ownerId: string,
  integrationId?: string,
): Promise<{ imported: number; scanned: number }> {
  let query = fromSca(client, "sca_integrations")
    .select("id, google_sub, google_email, access_token_ciphertext, refresh_token_ciphertext, token_expires_at, sync_token")
    .eq("owner_id", ownerId)
    .eq("provider", "google_contacts")
    .eq("status", "connected");
  if (integrationId) query = query.eq("id", integrationId);
  const listed = await query;
  if (listed.error) throw new Error(listed.error.message);
  const accounts = (Array.isArray(listed.data) ? listed.data : []) as GoogleRow[];
  if (accounts.length === 0) throw new Error("Chưa kết nối Google Contacts");
  let imported = 0;
  let scanned = 0;
  for (const account of accounts) {
    const token = await accessToken(client, ownerId, account);
    // Everyone this account already brought in, so a re-sync adds only new people.
    const seen = new Set<string>();
    for (let from = 0; ; from += 1000) {
      // The API returns at most 1000 rows per read, so read in pages.
      const existing = await fromSca(client, "sca_contacts")
        .select("full_name, phone, email")
        .eq("owner_id", ownerId)
        .eq("source_kind", "google")
        .eq("source_account", account.google_email)
        .order("id", { ascending: true })
        .range(from, from + 999);
      if (existing.error) throw new Error(existing.error.message);
      const rows = (existing.data ?? []) as Array<{ full_name: string; phone: string | null; email: string | null }>;
      rows.forEach((row) => seen.add(googleContactKey(row)));
      if (rows.length < 1000) break;
    }
    const payload: Record<string, unknown>[] = [];
    let pageToken = "";
    for (let page = 0; page < MAX_PAGES; page += 1) {
      const params = new URLSearchParams({
        personFields: "names,emailAddresses,phoneNumbers,organizations",
        pageSize: String(PAGE_SIZE),
      });
      if (pageToken) params.set("pageToken", pageToken);
      const response = await fetch(`${PEOPLE_URL}?${params.toString()}`, { headers: { Authorization: `Bearer ${token}` } });
      if (!response.ok) throw new Error(await peopleErrorText(response));
      const body = (await response.json()) as { connections?: Array<Record<string, unknown>>; nextPageToken?: string };
      const people = body.connections ?? [];
      scanned += people.length;
      for (const person of people) {
        const fullName = personName(person as { names?: Array<{ displayName?: string; givenName?: string; familyName?: string; metadata?: { primary?: boolean } }> });
        if (!fullName) continue;
        const emails = person.emailAddresses as Array<{ value?: string }> | undefined;
        const phones = person.phoneNumbers as Array<{ value?: string }> | undefined;
        const orgs = person.organizations as Array<{ name?: string; title?: string }> | undefined;
        const row = {
          owner_id: ownerId,
          created_by: ownerId,
          full_name: fullName.slice(0, 160),
          email: emails?.[0]?.value?.trim() || null,
          phone: phones?.[0]?.value?.trim() || null,
          company: orgs?.[0]?.name?.trim() || null,
          job_title: orgs?.[0]?.title?.trim() || null,
          source_kind: "google",
          source_account: account.google_email,
        };
        const key = googleContactKey(row);
        if (seen.has(key)) continue;
        seen.add(key);
        payload.push(row);
      }
      pageToken = body.nextPageToken ?? "";
      if (!pageToken) break;
    }
    for (let start = 0; start < payload.length; start += INSERT_CHUNK) {
      const chunk = payload.slice(start, start + INSERT_CHUNK);
      const inserted = await fromSca(client, "sca_contacts").insert(chunk as never);
      if (inserted.error) throw new Error(inserted.error.message);
      imported += chunk.length;
    }
    await fromSca(client, "sca_integrations")
      .update({ last_synced_at: new Date().toISOString(), contacts_count: seen.size } as never)
      .eq("id", account.id)
      .eq("owner_id", ownerId);
  }
  return { imported, scanned };
}

export async function listGoogleConnections(client: SupabaseClient, ownerId: string) {
  const { data, error } = await fromSca(client, "sca_integrations")
    .select("id, google_email, status, last_synced_at, contacts_count")
    .eq("owner_id", ownerId)
    .eq("provider", "google_contacts");
  if (error) throw new Error(error.message);
  return (Array.isArray(data) ? data : []).map((row) => {
    const item = row as { id: string; google_email: string | null; status: string; last_synced_at: string | null; contacts_count: number };
    return {
      id: item.id,
      email: item.google_email,
      status: item.status,
      lastSyncedAt: item.last_synced_at,
      contactsCount: item.contacts_count,
    };
  });
}

export async function disconnectGoogle(client: SupabaseClient, ownerId: string, id?: string): Promise<void> {
  let query = fromSca(client, "sca_integrations").delete().eq("owner_id", ownerId).eq("provider", "google_contacts");
  if (id) query = query.eq("id", id);
  const { error } = await query;
  if (error) throw new Error(error.message);
}
