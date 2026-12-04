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

## T3.1 — 2026-12-04 11:55

Dựng `supabase/functions/sca-api` bằng Hono, basePath `/sca-api`. Middleware đọc Bearer, không có user thì 401 đúng câu `SCA_UNAUTH_JSON`. Tài khoản `profiles.disabled_at` thì 403 `profile_blocked`. `npm run sync:core` chép 70 file core (kèm fieldInput, fieldSuggestions, i18n, vendor, toolCatalog, geminiSearch; bỏ test) vào `supabase/functions/_shared/sca` và thêm đuôi `.ts`. Lớp `supabase/functions/_shared/ai.ts` đọc `ai_providers`, ghi `ai_usage`, không log key. Chưa có model chat → 503. HTTP 401 của nhà cung cấp → 502.

Ruling: Hono nạp từ `esm.sh/hono@4.6.14` — `npm:hono` trần làm Deno test đi cài toàn bộ phụ thuộc Expo. Edge function khác trong repo cũng nạp thư viện qua esm.sh.

- ☑ P5.1 — `functions serve` local, GET không Bearer trả đúng 401.
- ⚠ P5.2 — không có `check_profile_access`, dùng `disabled_at`.
- ☑ P5.3 — sync:core 70 file.
- ⚠ P5.4 — AI chạy trên 3 provider của app, không có registry stage của web; Hono qua esm.sh.
- ☐ P5.5 — route nghiệp vụ để T3.2. ☐ P4.17 vẫn để T3.3.

Deno test `supabase/functions/sca-api/app_test.ts`: 8 pass, 0 fail (fetch giả). `npx tsc --noEmit` pass. `npm test`: 315 pass, 0 fail. `npx expo lint`: vẫn 3 error / 6 warning cũ, không thêm lỗi từ file mới.

## T3.2 — 2026-12-04 13:50

Port nốt route `app/api/sca` vào `sca-api`: analyze, promote, extract, assistant, search, opportunity, library, network-cleanup, mention-split, relation-trend, meeting-brief, meeting-history, advisor/*, i18n, photo. Giữ dossier/lookup đã viết. `GET /photo` trả `{url}`.

Sửa kiểu Deno: `c.json` dùng `ContentfulStatusCode` (Hono `4.6.15`, vì `4.6.14` chưa export kiểu này). `crypto.subtle.importKey` nhận bản sao `Uint8Array` mới. Test: `npx -y deno test --allow-env --allow-net --allow-read supabase/functions/sca-api/` — không `--no-check`.

- ☑ P5.5, P5.5a–P5.5k — route và mã lỗi như web.
- ⚠ P5.5l — không `sca_directory_full`; nhóm smart chỉ có câu chữ khớp rỗng tới khi có pgvector (T3.3).
- ⚠ P5.5m — ghi chú cá nhân đọc `sca_notes`.
- ☐ P4.17 — pgvector vẫn để T3.3. Test happy-path từng route (có DB) để T3.4.

`deno check` sạch. Deno test: 11 pass, 0 fail.
