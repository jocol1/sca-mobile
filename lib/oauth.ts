/** Deep-link redirects — must stay in sync with Supabase Auth allow-list + Google Cloud. */
export const OAUTH_REDIRECT = "sca://auth/callback";
export const GOOGLE_CONTACTS_REDIRECT = "sca://source-google";

export function supabaseGoogleCallback(projectUrl: string): string {
  const base = projectUrl.replace(/\/$/, "");
  return `${base}/auth/v1/callback`;
}

/** Map Google / Supabase OAuth errors to short Vietnamese copy. */
export function mapOAuthError(raw: string | null | undefined): string {
  const msg = String(raw || "").trim();
  if (!msg) return "Đăng nhập Google thất bại.";
  const lower = msg.toLowerCase();
  if (/access_denied|user.*cancel|cancelled|canceled/.test(lower)) return "Đã hủy đăng nhập Google.";
  if (/redirect_uri|redirect uri|mismatch/.test(lower)) {
    return "Redirect URI chưa khớp. Thêm callback Supabase vào Google Cloud Web client.";
  }
  if (/unauthorized_client|invalid_client|client.?id|secret/.test(lower)) {
    return "Google Client ID/Secret trên Supabase sai hoặc chưa cấu hình. Chạy: npm run auth:google";
  }
  if (/env\(supabase_auth_external_google/i.test(msg)) {
    return "Supabase chưa nhận Client ID Google (đừng config push khi thiếu biến môi trường). Chạy: npm run auth:google";
  }
  return msg.length > 180 ? `${msg.slice(0, 180)}…` : msg;
}
