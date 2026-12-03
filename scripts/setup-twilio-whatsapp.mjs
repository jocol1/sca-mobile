/**
 * Push Twilio credentials for WhatsApp OTP on project cwzjzblkjbnzyywxowgw.
 *
 * Required env:
 *   SUPABASE_AUTH_SMS_TWILIO_ACCOUNT_SID
 *   SUPABASE_AUTH_SMS_TWILIO_AUTH_TOKEN
 *   SUPABASE_AUTH_SMS_TWILIO_MESSAGE_SERVICE_SID  (Messaging Service with WhatsApp)
 * Optional:
 *   SUPABASE_ACCESS_TOKEN  (or ~/.supabase/access-token from `npx supabase login`)
 */
import { existsSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

const ref = "cwzjzblkjbnzyywxowgw";
const sid = process.env.SUPABASE_AUTH_SMS_TWILIO_ACCOUNT_SID?.trim();
const token = process.env.SUPABASE_AUTH_SMS_TWILIO_AUTH_TOKEN?.trim();
const msgSid = process.env.SUPABASE_AUTH_SMS_TWILIO_MESSAGE_SERVICE_SID?.trim();

if (!sid || !token || !msgSid) {
  console.error("Missing Twilio env: ACCOUNT_SID, AUTH_TOKEN, MESSAGE_SERVICE_SID");
  process.exit(1);
}

function accessToken() {
  if (process.env.SUPABASE_ACCESS_TOKEN) return process.env.SUPABASE_ACCESS_TOKEN.trim();
  const path = join(homedir(), ".supabase", "access-token");
  if (existsSync(path)) return readFileSync(path, "utf8").trim();
  return "";
}

const access = accessToken();
if (!access) {
  console.error("No Supabase access token. Run: npx supabase login");
  process.exit(1);
}

const body = {
  SMS_PROVIDER: "twilio",
  SMS_TWILIO_ACCOUNT_SID: sid,
  SMS_TWILIO_AUTH_TOKEN: token,
  SMS_TWILIO_MESSAGE_SERVICE_SID: msgSid,
  SMS_AUTOCONFIRM: false,
};

const res = await fetch(`https://api.supabase.com/v1/projects/${ref}/config/auth`, {
  method: "PATCH",
  headers: {
    Authorization: `Bearer ${access}`,
    "Content-Type": "application/json",
  },
  body: JSON.stringify(body),
});
const text = await res.text();
if (!res.ok) {
  console.error(res.status, text.slice(0, 600));
  process.exit(1);
}
console.log("Twilio WhatsApp SMS provider configured on", ref);
console.log("App already sends OTP with channel=whatsapp.");
