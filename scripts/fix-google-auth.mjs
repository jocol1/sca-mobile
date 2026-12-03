/**
 * Apply Google OAuth Web client onto linked SCA Supabase + optional .env sync.
 *
 * Usage:
 *   npm run auth:google
 *   node scripts/fix-google-auth.mjs
 *
 * Reads Client ID/Secret from real-estate-crm/.env.local (not printed).
 * Does NOT put credentials into supabase/config.jsonc — so a bare
 * `supabase config push` cannot wipe them with env(...) literals.
 */
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { homedir } from "node:os";
import { join } from "node:path";

const CRM_ENV = "E:/Thinhnguyen/real-estate-crm/.env.local";
const ROOT = "E:/Thinhnguyen/sca-mobile";
const REF = "cwzjzblkjbnzyywxowgw";
const GOOGLE_CALLBACK = `https://${REF}.supabase.co/auth/v1/callback`;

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

function syncAppEnv(clientId) {
  const envPath = join(ROOT, ".env");
  let text = existsSync(envPath) ? readFileSync(envPath, "utf8") : "";
  if (/EXPO_PUBLIC_GOOGLE_CLIENT_ID=/.test(text)) {
    text = text.replace(/EXPO_PUBLIC_GOOGLE_CLIENT_ID=.*/g, `EXPO_PUBLIC_GOOGLE_CLIENT_ID=${clientId}`);
  } else {
    text = `${text.trimEnd()}\nEXPO_PUBLIC_GOOGLE_CLIENT_ID=${clientId}\n`;
  }
  writeFileSync(envPath, text);
}

const crm = parseEnv(CRM_ENV);
const clientId = (crm.GOOGLE_CLIENT_ID || crm.NEXT_PUBLIC_GOOGLE_CLIENT_ID || "").trim();
const secret = (crm.GOOGLE_CLIENT_SECRET || "").trim();
if (!clientId || !secret) {
  console.error("Missing GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET in CRM .env.local");
  process.exit(1);
}

console.log("client_suffix", clientId.slice(-28));
console.log("required_google_redirect", GOOGLE_CALLBACK);

const access = readAccessToken();
if (access) {
  const body = {
    EXTERNAL_GOOGLE_ENABLED: true,
    EXTERNAL_GOOGLE_CLIENT_ID: clientId,
    EXTERNAL_GOOGLE_SECRET: secret,
    SITE_URL: "sca://auth/callback",
    URI_ALLOW_LIST: [
      "sca://auth/callback",
      "sca://source-google",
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
    console.error("mgmt_api_failed", res.status, text.slice(0, 400));
    process.exit(1);
  }
  try {
    const j = JSON.parse(text);
    console.log("remote_client_suffix", String(j.external_google_client_id || "").slice(-28));
    console.log("remote_site_url", j.site_url);
  } catch {
    console.log("mgmt_api", res.status);
  }
} else {
  // Fallback: push only redirect/nonce from config.jsonc + set secrets via env for one shot.
  const push = spawnSync(
    "npx.cmd",
    ["supabase", "config", "push", "--yes"],
    {
      cwd: ROOT,
      env: {
        ...process.env,
        SUPABASE_YES: "1",
        SUPABASE_AUTH_EXTERNAL_GOOGLE_CLIENT_ID: clientId,
        SUPABASE_AUTH_EXTERNAL_GOOGLE_SECRET: secret,
      },
      encoding: "utf8",
      shell: true,
    },
  );
  process.stdout.write(push.stdout || "");
  process.stderr.write(push.stderr || "");
  if (push.status !== 0) {
    console.error("config push failed; run: npx supabase login");
    process.exit(push.status ?? 1);
  }
  console.log("note", "No management API token — used config push with shell env.");
}

syncAppEnv(clientId);
console.log("synced EXPO_PUBLIC_GOOGLE_CLIENT_ID");
console.log("ok=true");
console.log(
  "google_cloud",
  "Authorized redirect URIs must include:",
  GOOGLE_CALLBACK,
  "and sca://source-google (Contacts sync).",
);
