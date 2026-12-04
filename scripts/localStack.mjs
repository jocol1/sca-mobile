// URL and keys of the LOCAL Supabase stack (`supabase start`). Never reads .env, so nothing here can reach the real project.
import { execSync } from "node:child_process";

export function localStack() {
  const raw = execSync("npx supabase status -o json", { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
  const status = JSON.parse(raw.slice(raw.indexOf("{"), raw.lastIndexOf("}") + 1));
  if (!/^http:\/\/(127\.0\.0\.1|localhost)[:/]/.test(status.API_URL)) throw new Error("Not a local stack.");
  return status;
}
