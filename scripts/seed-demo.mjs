/**
 * Tạo tài khoản mẫu + seed Source / Smart trên project SCA đã link.
 * Usage: node scripts/seed-demo.mjs
 */
import { createClient } from "@supabase/supabase-js";
import { readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";

const ROOT = "E:/Thinhnguyen/sca-mobile";
const REF = "cwzjzblkjbnzyywxowgw";
const URL = "https://cwzjzblkjbnzyywxowgw.supabase.co";

const EMAIL = "demo@smartcontact.app";
const PASSWORD = "Demo@123456";

function field(key, value) {
  return { key, value, kind: "fact", excerpt: value };
}

function seedAn() {
  return [
    field("alias", "Anh An"),
    field("full_name", "Nguyễn Văn An"),
    field("phone", "0901234567"),
    field("email", "an@abc.vn"),
    field("company", "Công ty ABC"),
    field("title", "CEO"),
    field("sector", "Bất động sản"),
    field("personality", "Thẳng, trọng người giữ lời."),
    field("motive", "Thành tựu, Địa vị"),
    field("counsel", "Lần sau hỏi mốc giải phóng mặt bằng."),
  ];
}

function seedBinh() {
  return [
    field("alias", "Bình"),
    field("full_name", "Trần Thị Bình"),
    field("phone", "0912345678"),
    field("email", "binh@xyz.vn"),
    field("company", "XYZ"),
    field("title", "Trưởng phòng KD"),
    field("sector", "BĐS nhà ở"),
  ];
}

function seedSourceLan() {
  return [
    field("full_name", "Phạm Thị Lan"),
    field("phone", "0987654321"),
    field("email", "lan@mail.vn"),
    field("company", "Delta Fund"),
    field("title", "Investment Manager"),
  ];
}

function seedSourceHung() {
  return [
    field("full_name", "Lê Minh Hùng"),
    field("phone", "0977123456"),
    field("company", "HLC"),
    field("title", "Giám đốc dự án"),
  ];
}

function serviceRoleKey() {
  if (process.env.SUPABASE_SERVICE_ROLE_KEY?.trim()) return process.env.SUPABASE_SERVICE_ROLE_KEY.trim();
  const out = spawnSync(
    "npx.cmd",
    ["supabase", "projects", "api-keys", `--remote=${REF}`],
    { cwd: ROOT, encoding: "utf8", shell: true },
  );
  const text = `${out.stdout || ""}${out.stderr || ""}`;
  const match = text.match(/"id":"service_role"[\s\S]*?"api_key":"([^"]+)"/);
  if (!match) throw new Error("Cannot read service_role key");
  return match[1];
}

const admin = createClient(URL, serviceRoleKey(), {
  auth: { persistSession: false, autoRefreshToken: false },
});

async function ensureUser() {
  const listed = await admin.auth.admin.listUsers({ perPage: 200 });
  let user = listed.data.users.find((u) => u.email === EMAIL);
  if (!user) {
    const { data, error } = await admin.auth.admin.createUser({
      email: EMAIL,
      password: PASSWORD,
      email_confirm: true,
      user_metadata: { display_name: "Demo SCA" },
    });
    if (error) throw new Error(error.message);
    user = data.user;
  } else {
    const { error } = await admin.auth.admin.updateUserById(user.id, {
      password: PASSWORD,
      email_confirm: true,
    });
    if (error) throw new Error(error.message);
  }
  return user;
}

async function main() {
  const user = await ensureUser();
  await admin.from("profiles").upsert({
    id: user.id,
    email: EMAIL,
    display_name: "Demo SCA",
    role: "user",
    disabled_at: null,
  });

  const { data: existing } = await admin
    .from("sca_dossiers")
    .select("id, display_name, stage")
    .eq("owner_id", user.id);
  const byName = new Map((existing ?? []).map((r) => [r.display_name, r]));

  const wanted = [
    {
      display_name: "Nguyễn Văn An",
      source_text: "Nguyễn Văn An — CEO ABC",
      fields: seedAn(),
      stage: "smart",
      is_favorite: true,
    },
    {
      display_name: "Trần Thị Bình",
      source_text: "Trần Thị Bình — TP KD XYZ",
      fields: seedBinh(),
      stage: "smart",
      is_favorite: false,
    },
    {
      display_name: "Phạm Thị Lan",
      source_text: "Phạm Thị Lan — Delta",
      fields: seedSourceLan(),
      stage: "source",
      is_favorite: false,
    },
    {
      display_name: "Lê Minh Hùng",
      source_text: "Lê Minh Hùng — HLC",
      fields: seedSourceHung(),
      stage: "source",
      is_favorite: false,
    },
  ];

  for (const row of wanted) {
    const prev = byName.get(row.display_name);
    if (prev) {
      await admin
        .from("sca_dossiers")
        .update({
          fields: row.fields,
          stage: row.stage,
          source_text: row.source_text,
          is_favorite: row.is_favorite,
          archived_at: null,
        })
        .eq("id", prev.id);
    } else {
      const { error } = await admin.from("sca_dossiers").insert({
        owner_id: user.id,
        ...row,
      });
      if (error) throw new Error(error.message);
    }
  }

  // One sample meeting + thread for Smart peers
  const { data: smart } = await admin
    .from("sca_dossiers")
    .select("id, display_name")
    .eq("owner_id", user.id)
    .eq("stage", "smart");
  const an = (smart ?? []).find((r) => r.display_name.includes("An"));
  if (an) {
    const starts = new Date();
    starts.setDate(starts.getDate() + 1);
    starts.setHours(9, 0, 0, 0);
    const { data: meetings } = await admin
      .from("sca_meetings")
      .select("id")
      .eq("owner_id", user.id)
      .eq("dossier_id", an.id)
      .limit(1);
    if (!(meetings ?? []).length) {
      await admin.from("sca_meetings").insert({
        owner_id: user.id,
        dossier_id: an.id,
        title: `Cafe với ${an.display_name}`,
        notes: "Chuẩn bị 1 trang vốn bridge",
        starts_at: starts.toISOString(),
        location: "Văn phòng ABC",
        status: "planned",
      });
    }
    const { data: threads } = await admin
      .from("sca_threads")
      .select("id")
      .eq("owner_id", user.id)
      .eq("dossier_id", an.id)
      .limit(1);
    if (!(threads ?? []).length) {
      const { data: thread } = await admin
        .from("sca_threads")
        .insert({
          owner_id: user.id,
          dossier_id: an.id,
          title: an.display_name,
          last_body: "Nhớ gửi bản tóm tắt trước họp",
          last_at: new Date().toISOString(),
        })
        .select("id")
        .single();
      if (thread?.id) {
        await admin.from("sca_messages").insert({
          owner_id: user.id,
          thread_id: thread.id,
          body: "Nhớ gửi bản tóm tắt trước họp",
          direction: "out",
        });
      }
    }
  }

  console.log("ok");
  console.log("email", EMAIL);
  console.log("password", PASSWORD);
  console.log("hint", "Đăng nhập app bằng email/password trên (hoặc chỉ username: demo)");
}

main().catch((e) => {
  console.error(e.message || e);
  process.exit(1);
});
