# AUTORUN-LOG

Nhật ký các task port SCA chạy liên tiếp khi chủ dự án vắng. Mỗi mục: đã làm gì, ☑ / ⚠ / ☐, kết quả test.

## T2.3b — 2026-12-04 11:38

Đã sửa `supabase/migrations/20261204180000_sca_legacy_data.sql`: không DROP `sca_threads` / `sca_messages`. Đổi tên thành `sca_legacy_threads` / `sca_legacy_messages`, giữ nguyên dòng, RLS chỉ chủ sở hữu, bỏ trigger `sca_messages_touch_thread` và `sca_threads_updated_at` cùng hàm `sca_touch_thread_on_message`. Cuộc hẹn trỏ hồ sơ Source, nếu khớp contact, ghi `source_ref` vào `sca_legacy_migration_log`. `scripts/assertLegacyMigration.sql` kiểm các điều kiện đó. `scripts/seedLegacyDossiers.ts` gọi `process.getBuiltinModule` vì `require` không có khi chạy bằng `tsx`.

Chạy local (không `db push`): `db reset --version 20261204140000` + seed + `migration up` + assert (pass). Chạy lại file migration trên DB đã chuyển: dữ liệu còn, assert pass. `db reset --no-seed` đầy đủ: dossiers 0, legacy threads 0, legacy messages 0, skip 0, không còn cột `stage`.

- ☑ P4.18, P4.19, P4.20, P4.21, P4.23 (giữ như T2.3, assert vẫn pass).
- ⚠ P4.22 — quan hệ chỉ tạo khi cả hai tên là contact Source; tên chỉ có trên dossier smart thì ghi log.
- ⚠ P4.24 — `stage` đã bỏ; hội thoại nằm ở bảng legacy (seed 2 thread, 3 message). App vẫn đọc `sca_threads` tới T6.15 nên màn tin nhắn chưa mở được hội thoại cũ. Cuộc hẹn Mai đã log `source_ref`.
- ☐ P4.17 — pgvector / `sca_embeddings` / `sca_match_contacts` để T3.3.

`npx tsc --noEmit` pass. `npm test`: 315 pass, 0 fail. `npx expo lint`: 3 error và 6 warning ở file có sẵn (`app/source-google.tsx`, `components/ConvertToSmartSheet.tsx`, `components/DuplicateReviewSheet.tsx`, `sources.tsx`, `_layout.tsx`, `power-map.tsx`), không phải do T2.3b.
