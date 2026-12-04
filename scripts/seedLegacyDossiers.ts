/**
 * Seed the pre-T2.3 shape: sca_dossiers.stage source/smart, counsel_* / library_doc /
 * source_relation / interaction / upcoming inside fields, plus sca_threads / sca_messages.
 * Run only against a database that still has sca_dossiers.stage (db reset up to T2.2).
 * An and Bình come from seedDossiers.ts. The other rows are the cases the migration must log.
 */
import type { ScaSavedField } from "../lib/types";

type SpawnResult = { status: number | null; stdout: string; stderr: string };
type SpawnSync = (
  command: string,
  args: readonly string[],
  options: { input: string; encoding: "utf8" },
) => SpawnResult;

function spawnSync(command: string, args: readonly string[], options: { input: string; encoding: "utf8" }): SpawnResult {
  const nodeProcess = process as typeof process & {
    getBuiltinModule?: (id: string) => { spawnSync: SpawnSync };
  };
  const builtin = nodeProcess.getBuiltinModule?.("node:child_process");
  if (!builtin) throw new Error("node:child_process is not available");
  return builtin.spawnSync(command, args, options);
}
import { seedAn, seedBinh } from "./seedDossiers";

export const LEGACY_OWNER_ID = "a0000000-0000-4000-8000-000000000001";
export const LEGACY_AN_ID = "b0000000-0000-4000-8000-000000000001";
export const LEGACY_BINH_ID = "b0000000-0000-4000-8000-000000000002";
export const LEGACY_KHANH_ID = "b0000000-0000-4000-8000-000000000003";
export const LEGACY_MAI_ID = "b0000000-0000-4000-8000-000000000004";
export const LEGACY_HA_ID = "b0000000-0000-4000-8000-000000000005";
export const LEGACY_LAN_ID = "b0000000-0000-4000-8000-000000000006";

const THREAD_AN = "c0000000-0000-4000-8000-000000000001";
const THREAD_ORPHAN = "c0000000-0000-4000-8000-000000000002";
const MSG_OUT = "e0000000-0000-4000-8000-000000000001";
const MSG_IN = "e0000000-0000-4000-8000-000000000002";
const MSG_ORPHAN = "e0000000-0000-4000-8000-000000000003";
const MEETING_MAI = "d0000000-0000-4000-8000-000000000001";

function field(key: string, value: string): ScaSavedField {
  return { key, value, kind: "fact", excerpt: value };
}

function valueOf(fields: ScaSavedField[], key: string): string {
  return fields.find((item) => item.key === key)?.value ?? "";
}

function sqlJson(value: unknown): string {
  const json = JSON.stringify(value);
  if (json.includes("$sca$")) throw new Error("Field JSON contains the dollar-quote tag.");
  return `$sca$${json}$sca$::jsonb`;
}

function sqlText(value: string): string {
  return `'${value.replace(/'/g, "''")}'`;
}

function dossier(input: {
  id: string;
  displayName: string;
  sourceText: string;
  fields: ScaSavedField[];
  stage: "source" | "smart";
  favorite?: boolean;
  archived?: boolean;
  pinned?: boolean;
  createdAt: string;
}): string {
  return `
INSERT INTO public.sca_dossiers (
  id, owner_id, display_name, source_text, fields, is_favorite, pinned_at, archived_at, stage, created_at
) VALUES (
  ${sqlText(input.id)}::uuid,
  ${sqlText(LEGACY_OWNER_ID)}::uuid,
  ${sqlText(input.displayName)},
  ${sqlText(input.sourceText)},
  ${sqlJson(input.fields)},
  ${input.favorite ? "true" : "false"},
  ${input.pinned ? `'${input.createdAt}'::timestamptz` : "NULL"},
  ${input.archived ? `'${input.createdAt}'::timestamptz` : "NULL"},
  ${sqlText(input.stage)},
  '${input.createdAt}'::timestamptz
);`;
}

export function legacySeedSql(): string {
  const anFields = seedAn();
  const binhFields = seedBinh();
  const anHistory = [
    {
      id: "h-an-new",
      at: "2026-11-20T02:00:00.000Z",
      advisor: "Giả Hủ",
      mode: "single",
      situation: valueOf(anFields, "counsel_situation"),
      move: valueOf(anFields, "counsel_move"),
      avoid: valueOf(anFields, "counsel_avoid"),
      ask: valueOf(anFields, "counsel_ask"),
      steps: [{ question: "Người này sợ mất điều gì nhất?", answer: "Mất cửa sổ vốn trước Tết" }],
    },
    {
      id: "h-an-old",
      at: "2026-08-01T02:00:00.000Z",
      advisor: "Tôn Quyền",
      mode: "single",
      situation: "Mới ký MOU, chưa nói vốn.",
      move: "Giữ nhịp 2 tuần.",
      avoid: "Đừng hỏi equity.",
      ask: "Ai giữ sổ?",
      steps: [],
    },
  ];

  return `
BEGIN;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'sca_dossiers' AND column_name = 'stage'
  ) THEN
    RAISE EXCEPTION 'seedLegacyDossiers cần schema cũ còn cột sca_dossiers.stage. Reset tới migration T2.2 trước.';
  END IF;
END $$;

DELETE FROM auth.users
WHERE id = ${sqlText(LEGACY_OWNER_ID)}::uuid
   OR email = 'legacy-seed@sca.local';

INSERT INTO auth.users (
  instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, recovery_token, email_change, email_change_token_new
) VALUES (
  '00000000-0000-0000-0000-000000000000',
  ${sqlText(LEGACY_OWNER_ID)}::uuid,
  'authenticated',
  'authenticated',
  'legacy-seed@sca.local',
  extensions.crypt('LegacySeed123!', extensions.gen_salt('bf')),
  now(),
  '{"provider":"email","providers":["email"]}'::jsonb,
  '{"display_name":"Legacy Seed"}'::jsonb,
  now(), now(),
  '', '', '', ''
);

INSERT INTO auth.identities (
  id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at
) VALUES (
  ${sqlText(LEGACY_OWNER_ID)}::uuid,
  ${sqlText(LEGACY_OWNER_ID)}::uuid,
  ${sqlText(LEGACY_OWNER_ID)},
  jsonb_build_object('sub', ${sqlText(LEGACY_OWNER_ID)}, 'email', 'legacy-seed@sca.local'),
  'email',
  now(), now(), now()
);

${dossier({
  id: LEGACY_AN_ID,
  displayName: "Nguyễn Văn An",
  sourceText: "Nguyễn Văn An — CEO Công ty ABC",
  stage: "smart",
  favorite: true,
  pinned: true,
  createdAt: "2026-03-01 01:00:00+00",
  fields: [
    ...anFields,
    field("counsel_advisor", "Giả Hủ"),
    field("counsel_plans", JSON.stringify(anHistory)),
    field("library_doc", "https://example.com/mou-kcn-abc"),
    field("library_doc", "MOU scan · file:///data/user/0/host.exp.exponent/cache/DocumentPicker/mou.pdf"),
    field("interaction", "Ngày: 01/05/2026\nLoại: meet\nGặp cà phê\nNói về quỹ đất"),
  ],
})}

${dossier({
  id: LEGACY_BINH_ID,
  displayName: "Trần Thị Bình",
  sourceText: "Trần Thị Bình — Trưởng phòng kinh doanh XYZ",
  stage: "smart",
  createdAt: "2026-03-02 01:00:00+00",
  fields: [
    ...binhFields,
    field("counsel_advisor", "Giả Hủ · Tôn Quyền"),
    field("library_doc", "C:\\Users\\Public\\Documents\\sca\\binh-event.pdf"),
  ],
})}

${dossier({
  id: LEGACY_KHANH_ID,
  displayName: "Ông Khánh",
  sourceText: "Ông Khánh — chủ tịch ABC",
  stage: "smart",
  archived: true,
  createdAt: "2026-01-15 01:00:00+00",
  fields: [
    field("full_name", "Ông Khánh"),
    field("company", "Công ty ABC"),
    field("counsel_situation", "Duyệt vốn trên 50 tỷ."),
    field("counsel_advisor", "Luật sư Hạnh"),
  ],
})}

${dossier({
  id: LEGACY_MAI_ID,
  displayName: "Mai Trần",
  sourceText: "Mai Trần — CEO Quỹ Delta",
  stage: "source",
  favorite: true,
  createdAt: "2026-02-01 03:00:00+00",
  fields: [
    field("alias", "Chị Mai"),
    field("full_name", "Mai Trần"),
    field("phone", "0909000111"),
    field("email", "mai@delta.vn"),
    field("company", "Quỹ Delta"),
    field("title", "CEO"),
    field("source_relation", "Cô Hà · bạn"),
    field("source_relation", "Nguyễn Văn An · đối tác"),
    field("source_relation", "Người không có trong danh bạ · quen sự kiện"),
    field("source_history", "Ngày: 02/01/2026\nGọi hỏi giấy tờ quỹ"),
    field("source_history", "Gặp nhanh ở quán"),
    field("source_note", "Giới thiệu An năm 2024."),
    field("library_doc", "Ghi chú tay về quỹ Delta"),
    field("interaction", "Ngày: 11/11/2026\nEmail gửi bản tóm tắt"),
    field("upcoming", "Ngày: 20/12/2026\nGọi lại quỹ Delta"),
    field("upcoming", "Nhớ hỏi lại"),
  ],
})}

${dossier({
  id: LEGACY_HA_ID,
  displayName: "Hà Nguyễn",
  sourceText: "Hà Nguyễn — bạn của Mai",
  stage: "source",
  createdAt: "2026-02-02 03:00:00+00",
  fields: [
    field("alias", "Cô Hà"),
    field("full_name", "Hà Nguyễn"),
    field("phone", "0911222333"),
    field("birth_date", "22/07/1989"),
  ],
})}

${dossier({
  id: LEGACY_LAN_ID,
  displayName: "Cô Lan",
  sourceText: "Cô Lan — khách của Bình",
  stage: "source",
  createdAt: "2026-02-03 03:00:00+00",
  fields: [
    field("full_name", "Cô Lan"),
    field("phone", "0988000111"),
    field("birth_date", "không rõ"),
    field("library_doc", "Danh thiếp · file:///data/user/0/host.exp.exponent/cache/ImagePicker/lan.jpg"),
  ],
})}

INSERT INTO public.sca_threads (id, owner_id, dossier_id, title, created_at, updated_at)
VALUES
  (${sqlText(THREAD_AN)}::uuid, ${sqlText(LEGACY_OWNER_ID)}::uuid, ${sqlText(LEGACY_AN_ID)}::uuid, 'Anh An', '2026-11-01 02:00:00+00', '2026-11-01 02:00:00+00'),
  (${sqlText(THREAD_ORPHAN)}::uuid, ${sqlText(LEGACY_OWNER_ID)}::uuid, NULL, 'Nháp', '2026-11-02 02:00:00+00', '2026-11-02 02:00:00+00');

INSERT INTO public.sca_messages (id, owner_id, thread_id, body, direction, created_at)
VALUES
  (${sqlText(MSG_OUT)}::uuid, ${sqlText(LEGACY_OWNER_ID)}::uuid, ${sqlText(THREAD_AN)}::uuid, 'Mình gửi phương án vốn.', 'out', '2026-11-01 02:00:00+00'),
  (${sqlText(MSG_IN)}::uuid, ${sqlText(LEGACY_OWNER_ID)}::uuid, ${sqlText(THREAD_AN)}::uuid, 'Ok, xem trước Tết.', 'in', '2026-11-01 02:05:00+00'),
  (${sqlText(MSG_ORPHAN)}::uuid, ${sqlText(LEGACY_OWNER_ID)}::uuid, ${sqlText(THREAD_ORPHAN)}::uuid, 'Tin nháp không có người nhận.', 'out', '2026-11-02 02:00:00+00');

INSERT INTO public.sca_meetings (id, owner_id, dossier_id, title, notes, starts_at, location)
VALUES (
  ${sqlText(MEETING_MAI)}::uuid,
  ${sqlText(LEGACY_OWNER_ID)}::uuid,
  ${sqlText(LEGACY_MAI_ID)}::uuid,
  'Cafe với Mai',
  '',
  '2026-12-08 02:00:00+00',
  'Quận 1'
);

COMMIT;

SELECT stage, count(*) AS dossiers
FROM public.sca_dossiers
WHERE owner_id = ${sqlText(LEGACY_OWNER_ID)}::uuid
GROUP BY stage
ORDER BY stage;
`;
}

function main(): void {
  const sql = legacySeedSql();
  const result = spawnSync(
    "docker",
    ["exec", "-i", "supabase_db_sca-mobile", "psql", "-U", "postgres", "-d", "postgres", "-v", "ON_ERROR_STOP=1"],
    { input: sql, encoding: "utf8" },
  );
  if (result.stdout) process.stdout.write(result.stdout);
  if (result.stderr) process.stderr.write(result.stderr);
  if (result.status !== 0) process.exit(result.status ?? 1);
}

const entry = process.argv[1]?.replace(/\\/g, "/") ?? "";
if (entry.endsWith("scripts/seedLegacyDossiers.ts")) main();
