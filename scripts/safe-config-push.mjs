/**
 * supabase config push that refuses to run without Google env vars resolved.
 * Prevents remote client_id becoming the literal "env(SUPABASE_AUTH_...)".
 */
import { spawnSync } from "node:child_process";
import { readFileSync, existsSync } from "node:fs";

const ROOT = "E:/Thinhnguyen/sca-mobile";
const CRM_ENV = "E:/Thinhnguyen/real-estate-crm/.env.local";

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

let clientId = process.env.SUPABASE_AUTH_EXTERNAL_GOOGLE_CLIENT_ID?.trim() || "";
let secret = process.env.SUPABASE_AUTH_EXTERNAL_GOOGLE_SECRET?.trim() || "";

if ((!clientId || !secret) && existsSync(CRM_ENV)) {
  const crm = parseEnv(CRM_ENV);
  clientId = clientId || (crm.GOOGLE_CLIENT_ID || crm.NEXT_PUBLIC_GOOGLE_CLIENT_ID || "").trim();
  secret = secret || (crm.GOOGLE_CLIENT_SECRET || "").trim();
}

if (!clientId || !secret || !clientId.endsWith(".apps.googleusercontent.com")) {
  console.error("Refuse config push: missing/invalid Google Client ID or Secret.");
  console.error("Run: npm run auth:google");
  process.exit(1);
}

const r = spawnSync("npx.cmd", ["supabase", "config", "push", "--yes", ...process.argv.slice(2)], {
  cwd: ROOT,
  env: {
    ...process.env,
    SUPABASE_YES: "1",
    SUPABASE_AUTH_EXTERNAL_GOOGLE_CLIENT_ID: clientId,
    SUPABASE_AUTH_EXTERNAL_GOOGLE_SECRET: secret,
  },
  encoding: "utf8",
  shell: true,
  stdio: "inherit",
});
process.exit(r.status ?? 1);
