import { corsHeaders, error, json } from "../_shared/cors.ts";
import { requireAdmin } from "../_shared/supabase.ts";

function loginEmail(raw: string): string {
  const value = raw.trim().toLowerCase();
  return value.includes("@") ? value : `${value}@smartcontact.app`;
}

async function listUsers(admin: Awaited<ReturnType<typeof requireAdmin>>["admin"]) {
  const { data, error: qErr } = await admin
    .from("profiles")
    .select("id, email, display_name, role, disabled_at, created_at")
    .order("created_at", { ascending: false })
    .limit(200);
  if (qErr) throw new Error(qErr.message);

  const phoneById = new Map<string, string | null>();
  let page = 1;
  for (;;) {
    const { data: authPage, error: authErr } = await admin.auth.admin.listUsers({ page, perPage: 200 });
    if (authErr) throw new Error(authErr.message);
    for (const row of authPage.users) {
      phoneById.set(row.id, row.phone ?? null);
    }
    if (authPage.users.length < 200) break;
    page += 1;
    if (page > 10) break;
  }

  const users = (data ?? []).map((row) => ({
    ...row,
    phone: phoneById.get(row.id) ?? null,
  }));
  return json({ users });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  try {
    const { admin, user } = await requireAdmin(req);
    if (req.method === "GET") return await listUsers(admin);
    if (req.method !== "POST") return error("Method not allowed", 405);

    const body = await req.json().catch(() => ({}));
    const action = String((body as { action?: string }).action ?? "");
    // functions.invoke defaults to POST — empty/list = same as GET
    if (!action || action === "list") return await listUsers(admin);

    if (action === "create") {
      const email = loginEmail(String((body as { email?: string }).email ?? ""));
      const password = String((body as { password?: string }).password ?? "");
      if (!email || password.length < 6) throw new Error("Email và mật khẩu (≥6) bắt buộc.");
      // Password is stored hashed in auth.users (never plaintext in profiles).
      const { data, error: createErr } = await admin.auth.admin.createUser({
        email,
        password,
        email_confirm: true,
        user_metadata: { display_name: String((body as { display_name?: string }).display_name ?? email.split("@")[0]) },
      });
      if (createErr || !data.user) throw new Error(createErr?.message ?? "Không tạo được user.");
      await admin.from("profiles").upsert({
        id: data.user.id,
        email,
        display_name: String((body as { display_name?: string }).display_name ?? email.split("@")[0]),
        role: (body as { role?: string }).role === "admin" ? "admin" : "user",
      });
      return json({ ok: true, id: data.user.id });
    }

    if (action === "setPassword") {
      const id = String((body as { id?: string }).id ?? "");
      const password = String((body as { password?: string }).password ?? "");
      if (!id) throw new Error("Thiếu id.");
      if (password.length < 6) throw new Error("Mật khẩu ≥6 ký tự.");
      const { error: pwErr } = await admin.auth.admin.updateUserById(id, { password });
      if (pwErr) throw new Error(pwErr.message);
      return json({ ok: true });
    }

    if (action === "setRole") {
      const id = String((body as { id?: string }).id ?? "");
      const role = (body as { role?: string }).role === "admin" ? "admin" : "user";
      if (!id) throw new Error("Thiếu id.");
      if (id === user.id && role !== "admin") throw new Error("Không tự bỏ quyền admin của mình.");
      const { error: upErr } = await admin.from("profiles").update({ role }).eq("id", id);
      if (upErr) throw new Error(upErr.message);
      return json({ ok: true });
    }

    if (action === "setDisabled") {
      const id = String((body as { id?: string }).id ?? "");
      const disabled = Boolean((body as { disabled?: boolean }).disabled);
      if (!id) throw new Error("Thiếu id.");
      if (id === user.id && disabled) throw new Error("Không tự khóa chính mình.");
      const { error: banErr } = await admin.auth.admin.updateUserById(id, {
        ban_duration: disabled ? "876000h" : "none",
      });
      if (banErr) throw new Error(banErr.message);
      const { error: upErr } = await admin
        .from("profiles")
        .update({ disabled_at: disabled ? new Date().toISOString() : null })
        .eq("id", id);
      if (upErr) throw new Error(upErr.message);
      return json({ ok: true });
    }

    throw new Error("Action không hỗ trợ.");
  } catch (err) {
    return error(err instanceof Error ? err.message : "Lỗi admin-users", 400);
  }
});
