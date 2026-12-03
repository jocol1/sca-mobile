import { createClient } from "@supabase/supabase-js";
import { seedAn, seedBinh } from "../lib/demoSeed";

const url = process.env.EXPO_PUBLIC_SUPABASE_URL ?? "";
const service = process.env.SUPABASE_SERVICE_ROLE_KEY ?? "";
if (!url || !service) throw new Error("Missing EXPO_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY");

const admin = createClient(url, service, { auth: { persistSession: false, autoRefreshToken: false } });
const email = "admin@smartcontact.app";
const passwords = ["123456", "123"];

async function createUser() {
  for (const password of passwords) {
    const { data, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true });
    if (data.user) return { user: data.user, password };
    if (error?.message.toLowerCase().includes("already")) {
      const listed = await admin.auth.admin.listUsers();
      const user = listed.data.users.find((row) => row.email === email);
      if (user) return { user, password };
    }
    if (!/password|weak|length/i.test(error?.message ?? "")) {
      throw new Error(error?.message ?? JSON.stringify(error));
    }
  }
  throw new Error("Could not create admin user");
}

async function main() {
  const { user } = await createUser();
  const password = "123456";
  const { error: resetError } = await admin.auth.admin.updateUserById(user.id, { password, email_confirm: true });
  if (resetError) throw new Error(resetError.message);
  const { data: existing, error: listError } = await admin.from("sca_dossiers").select("display_name").eq("owner_id", user.id);
  if (listError) throw new Error(listError.message);
  const names = new Set((existing ?? []).map((row) => row.display_name));
  const rows = [
    {
      owner_id: user.id,
      display_name: "Nguyễn Văn An",
      source_text: "Nguyễn Văn An — CEO Công ty ABC",
      fields: seedAn(),
      is_favorite: true,
    },
    {
      owner_id: user.id,
      display_name: "Trần Thị Bình",
      source_text: "Trần Thị Bình — Trưởng phòng kinh doanh XYZ",
      fields: seedBinh(),
      is_favorite: false,
    },
  ].filter((row) => !names.has(row.display_name));
  if (rows.length) {
    const { error } = await admin.from("sca_dossiers").insert(rows);
    if (error) throw new Error(error.message);
  }
  const { error: profileError } = await admin.from("profiles").upsert({
    id: user.id,
    email,
    display_name: "admin",
    role: "admin",
    disabled_at: null,
  });
  if (profileError) throw new Error(profileError.message);
  process.stdout.write(`ok ${email} ${password}\n`);
}

main().catch((error) => {
  const message = error instanceof Error ? error.message : JSON.stringify(error);
  process.stderr.write(`${message}\n`);
  process.exit(1);
});
