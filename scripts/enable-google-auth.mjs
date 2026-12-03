/**
 * Enable Google provider on the linked Supabase project.
 * Requires shell env:
 *   SUPABASE_ACCESS_TOKEN (or logged-in CLI)
 *   SUPABASE_AUTH_EXTERNAL_GOOGLE_CLIENT_ID
 *   SUPABASE_AUTH_EXTERNAL_GOOGLE_SECRET
 *
 * Also add Authorized redirect URI in Google Cloud:
 *   https://cwzjzblkjbnzyywxowgw.supabase.co/auth/v1/callback
 */
import { execFileSync } from "node:child_process";

const clientId = process.env.SUPABASE_AUTH_EXTERNAL_GOOGLE_CLIENT_ID?.trim();
const secret = process.env.SUPABASE_AUTH_EXTERNAL_GOOGLE_SECRET?.trim();
if (!clientId || !secret) {
  console.error("Missing SUPABASE_AUTH_EXTERNAL_GOOGLE_CLIENT_ID / SECRET");
  console.error("Create OAuth Web client in Google Cloud, then rerun.");
  process.exit(1);
}

const ref = "cwzjzblkjbnzyywxowgw";
const body = {
  EXTERNAL_GOOGLE_ENABLED: true,
  EXTERNAL_GOOGLE_CLIENT_ID: clientId,
  EXTERNAL_GOOGLE_SECRET: secret,
};

const token =
  process.env.SUPABASE_ACCESS_TOKEN ||
  (() => {
    try {
      return execFileSync("npx", ["supabase", "projects", "api-keys", "--project-ref", ref, "-o", "json"], {
        encoding: "utf8",
      });
    } catch {
      return "";
    }
  })();

// Prefer Management API via curl-like fetch with access token from ~/.supabase
import { readFileSync, existsSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

function readAccessToken() {
  if (process.env.SUPABASE_ACCESS_TOKEN) return process.env.SUPABASE_ACCESS_TOKEN;
  const path = join(homedir(), ".supabase", "access-token");
  if (existsSync(path)) return readFileSync(path, "utf8").trim();
  return "";
}

const access = readAccessToken();
if (!access) {
  console.error("No SUPABASE_ACCESS_TOKEN / ~/.supabase/access-token. Run: npx supabase login");
  process.exit(1);
}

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
  console.error(res.status, text.slice(0, 500));
  process.exit(1);
}
console.log("Google provider enabled on", ref);
void token;
