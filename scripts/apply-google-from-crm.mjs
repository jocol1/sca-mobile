/**
 * Apply CRM Google OAuth Web client credentials onto SCA Supabase auth.
 * Reads Client ID/Secret from real-estate-crm/.env.local (not printed).
 * Requires: npx supabase login (Management API access token).
 */
import { readFileSync, existsSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

const CRM_ENV = "E:/Thinhnguyen/real-estate-crm/.env.local";
const REF = "cwzjzblkjbnzyywxowgw";
const REDIRECT = `https://${REF}.supabase.co/auth/v1/callback`;

function parseEnv(path) {
  return Object.fromEntries(
    readFileSync(path, "utf8")
      .split(/\r?\n/)
      .filter((line) => line && !line.startsWith("#") && line.includes("="))
      .map((line) => {
        const i = line.indexOf("=");
        return [line.slice(0, i).trim(), line.slice(i + 1).trim().replace(/^["']|["']$/g, "")];
      }),
  );
}

function readAccessToken() {
  if (process.env.SUPABASE_ACCESS_TOKEN) return process.env.SUPABASE_ACCESS_TOKEN.trim();
  for (const path of [
    join(homedir(), ".supabase", "access-token"),
    join(process.env.APPDATA || "", "supabase", "access-token"),
    join(process.env.LOCALAPPDATA || "", "supabase", "access-token"),
  ]) {
    if (path && existsSync(path)) {
      const t = readFileSync(path, "utf8").trim();
      if (t) return t;
    }
  }
  return "";
}

const crm = parseEnv(CRM_ENV);
const clientId = (crm.GOOGLE_CLIENT_ID || crm.NEXT_PUBLIC_GOOGLE_CLIENT_ID || "").trim();
const secret = (crm.GOOGLE_CLIENT_SECRET || "").trim();
if (!clientId || !secret) {
  console.error("Missing GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET in CRM .env.local");
  process.exit(1);
}
if (!clientId.endsWith(".apps.googleusercontent.com")) {
  console.error("Client ID does not look like a Google OAuth client");
  process.exit(1);
}

const access = readAccessToken();
if (!access) {
  console.error("No Supabase access token. Run: npx supabase login");
  console.error("Then rerun: node scripts/apply-google-from-crm.mjs");
  process.exit(2);
}

const body = {
  EXTERNAL_GOOGLE_ENABLED: true,
  EXTERNAL_GOOGLE_CLIENT_ID: clientId,
  EXTERNAL_GOOGLE_SECRET: secret,
  SITE_URL: "sca://auth/callback",
  URI_ALLOW_LIST: [
    "sca://auth/callback",
    "sca://**",
    "http://127.0.0.1:3000",
    "https://127.0.0.1:3000",
    "http://localhost:3010",
    "http://localhost:8081",
  ].join(","),
};

const res = await fetch(`https://api.supabase.com/v1/projects/${REF}/config/auth`, {
  method: "PATCH",
  headers: {
    Authorization: `Bearer ${access}`,
    "Content-Type": "application/json",
  },
  body: JSON.stringify(body),
});
const text = await res.text();
if (!res.ok) {
  console.error("PATCH failed", res.status, text.slice(0, 400));
  process.exit(1);
}

let remoteClient = "";
try {
  remoteClient = JSON.parse(text)?.external_google_client_id || "";
} catch {
  /* ignore */
}
console.log("ok=true");
console.log("project", REF);
console.log("client_id_suffix", clientId.slice(-24));
console.log("remote_client_suffix", String(remoteClient).slice(-24));
console.log("required_google_redirect", REDIRECT);
console.log(
  "note",
  "In Google Cloud Console → Credentials → this Web client → Authorized redirect URIs, add the URL above if missing.",
);
