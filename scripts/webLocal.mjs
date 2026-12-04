// Expo web against the local stack: `node scripts/webLocal.mjs` (port 8099).
import { spawn } from "node:child_process";
import { localStack } from "./localStack.mjs";

const status = localStack();
spawn("npx", ["expo", "start", "--web", "--port", "8099"], {
  stdio: "inherit",
  shell: true,
  env: { ...process.env, EXPO_PUBLIC_SUPABASE_URL: status.API_URL, EXPO_PUBLIC_SUPABASE_ANON_KEY: status.ANON_KEY, BROWSER: "none" },
});
