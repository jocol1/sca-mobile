import { createClient } from "@supabase/supabase-js";
import { readFileSync } from "node:fs";

const env = Object.fromEntries(
  readFileSync(new URL("../.env", import.meta.url), "utf8")
    .split(/\r?\n/)
    .filter((line) => line && !line.startsWith("#"))
    .map((line) => {
      const i = line.indexOf("=");
      return [line.slice(0, i), line.slice(i + 1).replace(/^["']|["']$/g, "")];
    }),
);

const sb = createClient(env.EXPO_PUBLIC_SUPABASE_URL, env.EXPO_PUBLIC_SUPABASE_ANON_KEY);
for (const phone of ["+84901234567", "+84859151690"]) {
  const send = await sb.auth.signInWithOtp({ phone });
  console.log("otp_send", phone, send.error?.message ?? "ok");
  const verify = await sb.auth.verifyOtp({ phone, token: "123456", type: "sms" });
  console.log("otp_verify", phone, verify.error?.message ?? `ok:${Boolean(verify.data.session)}`);
  await sb.auth.signOut();
}

const password = await sb.auth.signInWithPassword({
  email: "admin@smartcontact.app",
  password: "123456",
});
console.log("password", password.error?.message ?? `ok:${Boolean(password.data.session)}`);
await sb.auth.signOut();

const google = await sb.auth.signInWithOAuth({
  provider: "google",
  options: { redirectTo: "sca://auth/callback", skipBrowserRedirect: true },
});
console.log("google", google.error?.message ?? (google.data.url ? "has-url" : "no-url"));
