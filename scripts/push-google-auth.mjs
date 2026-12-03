/**
 * Set Google Client ID/Secret via `supabase config push` using CRM .env.local.
 * Avoids needing a raw Management API token file.
 */
import { readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";

const CRM_ENV = "E:/Thinhnguyen/real-estate-crm/.env.local";
const workdir = "E:/Thinhnguyen/sca-mobile";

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

const crm = parseEnv(CRM_ENV);
const clientId = (crm.GOOGLE_CLIENT_ID || crm.NEXT_PUBLIC_GOOGLE_CLIENT_ID || "").trim();
const secret = (crm.GOOGLE_CLIENT_SECRET || "").trim();
if (!clientId || !secret) {
  console.error("Missing Google credentials in CRM .env.local");
  process.exit(1);
}

const env = {
  ...process.env,
  SUPABASE_YES: "1",
  SUPABASE_AUTH_EXTERNAL_GOOGLE_CLIENT_ID: clientId,
  SUPABASE_AUTH_EXTERNAL_GOOGLE_SECRET: secret,
};

console.log("pushing auth google client suffix", clientId.slice(-24));
const r = spawnSync("npx.cmd", ["supabase", "config", "push", "--yes"], {
  cwd: workdir,
  env,
  encoding: "utf8",
  shell: false,
});
if (r.stdout) process.stdout.write(r.stdout);
if (r.stderr) process.stderr.write(r.stderr);
process.exit(r.status ?? 1);
