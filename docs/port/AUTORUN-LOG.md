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

## T3.3 — 2026-12-04 14:20

Migration `20261204220000_sca_vector_google_tokens.sql`. Local only: `npx supabase db reset --no-seed` (không `db push`). `scripts/assertVector.sql` pass. `sca_match_contacts` trên DB trống trả 0 dòng.

Google: đã DROP `access_token` / `refresh_token` trên `sca_google_accounts` và `sca_integrations`. Token chỉ còn ciphertext AES-GCM. Sync People API nằm ở edge (`POST /sai/integrations/google/sync`), mỗi trang 40 người. App không còn đọc token plaintext.

Import trực tiếp `POST /sai/integrations/import`: tối đa 1000 dòng, insert từng đợt 40. Không chạy worker nền đếm embedding.

Route `/sai` thêm contacts CRUD, groups/:id + members, duplicates/ignore, relations (đọc), notes, settings, integrations.

- ☑ P4.17 (⚠ không `sca_ai_models`, trigger chỉ `sca_contacts`).
- ☑ C-36, C-37, C-40, C-41, C-49, C-51, C-53, C-54, C-55, C-66, C-67, C-69, C-70, C-71, C-86, C-87, C-97.
- ⚠ C-58 — mới GET relations, chưa POST/PATCH/DELETE.
- ⚠ C-84 — `GET /sai/integrations/google/start` trả `{authUrl}`; cần `origin`.
- ⚠ C-85 — callback là `POST {code, origin}` kèm Bearer. Web là GET HTML + cookie, edge không có cookie trình duyệt.
- ⚠ C-88 — nhập thẳng trong request, không batch nền / preview file.
- ⚠ C-97 — `follow_up_reminders` map `reminders_enabled`. Đã thêm `birthday_reminders`, `default_view`. Khóa dòng là `user_id`.
- ☐ C-42–C-48, C-50, C-52, C-56, C-57, C-59–C-65, C-72–C-82, C-89–C-96, C-98–C-101 — avatar, share, bulk-delete, tags, scan, chat, storage, export. Để tiếp vì màn hình Phase 6 mới gọi.

`deno check` sạch. Deno test không `--no-check`: 12 pass. `npx tsc --noEmit` pass. `npm test`: 315 pass.

## T3.4 — 2026-12-04 14:35

`supabase/functions/sca-api/routes_test.ts` cùng `app_test.ts`. Deno test cả thư mục, không `--no-check`: 15 pass.

- ☑ 401 đúng `SCA_UNAUTH_JSON` cho dossiers, extract, search, i18n và các GET/POST `/sai` chính.
- ☑ Validate: extract rỗng, search rỗng, contact thiếu tên, note thiếu nội dung, follow-up thiếu field, import rỗng / quá 1000, i18n thiếu lang.
- ☑ Happy shape: directory `{rows,total}`, notes `{notes:[]}`, contact `{id,source,source_ref}`, dashboard/groups/follow-ups/settings/integrations 200 với DB giả.
- ⚠ Route AI (analyze, assistant, advisor, library summarize) chỉ có 401/validate hoặc fetch giả ở `app_test.ts`, chưa so JSON với web trên DB thật.
- ☐ Route SAI chưa port (scan, chat, storage, avatar, bulk-delete) không có test.

## T4.1 — 2026-12-04 14:45

`lib/sca/http.ts`: `scaFetch(path)` gọi `${EXPO_PUBLIC_SUPABASE_URL}/functions/v1/sca-api/${path}`, gắn Bearer phiên và `apikey`. 401 thì đăng xuất. 403 giữ `profile_blocked`. 503 rỗng thì "AI chưa cấu hình". Lỗi có `status`.

- ☑ Client HTTP. `npm test`: 316 pass (thêm `httpError.test.ts`). `npx tsc --noEmit` pass.
- ☐ T4.2–T4.4, Phase 5–7 chưa làm.

## T4.2 + T4.3 — 2026-12-04 (Claude làm tiếp từ đây)

Chép 18 hook sang `hooks/sca/` và 6 client lib sang `lib/sca/client/`. `scaRequest` (lib/sca/http.ts) nhận URL web nên code hook gần như nguyên văn. Chép `useChatbotTakeover` (assistantBridge hết stub) và `locales/sections/smartContact.ts`. Cài `@react-native-async-storage/async-storage` bằng `expo install`.

- ☑ P6.1, P6.4. ⚠ P6.2, P6.3, P6.5. ☐ P6.6 (T4.4 chờ Phase 6).

`npx tsc --noEmit` pass. `npm test`: 317 pass. `npx expo lint`: vẫn 3 error / 6 warning cũ.

## T5.1–T5.2, một phần T5.3, T6.1 — 2026-12-04

Theme web (blue-700/slate, parchment), font Inter + Be Vietnam Pro, các component nền cho màn danh sách (`components/sca/`), và màn danh sách người mới thay màn cũ ở `/smart`.

Kiểm trên Expo web (375px và 1024px) + Supabase local qua `sca-api`: tìm, xoá ô tìm, lọc, yêu thích, ghim, nhân bản, chia sẻ, chọn nhiều, chọn tất cả, về Sources, xoá, xuất, nhập.

- ☑ A1, A3, A4, A10, A11, A13, A15–A20.
- ⚠ A9, A12, A14, A21–A23, U1, U19–U21 — chưa thử máy thật (A23: chưa dựng lỗi).
- ☐ A2 (giọng nói), A5–A8 (chờ T6.2–T6.5). Dòng người bấm vào chưa mở gì.
- ☐ T5.3 còn: ScaScreenHeader, ScaSwipeTabs, ScaDossierShell, FieldEditor, FieldSuggestions, InlineFieldRow, AiGuessChip, ScaSaveBar, ScaFormActions, ScaMic.
- ☐ T5.4 i18n 7 ngôn ngữ (hiện chỉ tiếng Việt). `storeScaLang` dùng `window`/localStorage, cần sửa cho native.

Lần đầu chạy `sca-api` với database thật (local) — các test T3 trước đó dùng DB giả. Máy này thiếu image PostgREST v17.1 (`supabase/.temp/rest-version`) nên API trả 503; khi kiểm đã tạm ghi v14.1 rồi trả lại.

Công cụ chạy lại: `node scripts/webLocal.mjs`, `node scripts/seedLocalUser.mjs` (chỉ nhận stack local).

`npx tsc --noEmit` pass. `npm test`: 317 pass. `npx expo lint`: vẫn 3 error / 6 warning cũ.

## Một phần T5.3, T6.5, T6.6 — 2026-12-04

Màn hồ sơ `/sca/<id>`: header (yêu thích, Về Sources), tab Hồ sơ nhân vật (sửa tại chỗ, chân dung, điểm mạnh/hạn chế, ghi chú, lấy số điện thoại từ Nguồn) và sheet AI phân tích. Bấm vào người trong danh sách giờ mở màn này.

Kiểm trên Expo web (375px và 800px) + Supabase local. Sửa một lỗi tìm ra khi kiểm: rời màn với ô tên đã xoá trắng sẽ ghi trống cả tên lẫn bí danh.

- ☑ A5, A47, A50, A51.
- ⚠ A53, A55–A59, U3, U9, U22, U24 — xem ghi chú trong parity.
- ☐ A48, A49 (chờ tab thứ hai, T6.7), A52 (T6.3), A54 (T6.13).
- Màn cũ `app/person/[id].tsx` còn nguyên; dashboard, lịch gặp, Sources vẫn link tới nó.

`npx tsc --noEmit` pass. `npm test`: 317 pass. `npx expo lint`: vẫn 3 error / 6 warning cũ.

## T6.7 — 2026-12-04

Tab Tâm lý & hành vi và menu chuyển tab của hồ sơ (`ScaDossierShell`, `ScaSwipeTabs`). Menu chỉ liệt kê tab đã có màn (2/8); "Mức hoàn thiện" vẫn tính trên cả 8 mục như web.

Khác web: thanh điểm DISC/VAKAD tự viết (`ScoreSlider`, không thêm thư viện native); mục đang chọn ở menu bên tô một màu thay vì chuyển màu; chưa có mic; `InlineFieldRow` chưa có dòng theo ngày (làm cùng tab đầu tiên dùng tới, T6.8).

Kiểm trên Expo web (375px và 800px) + Supabase local, đề xuất AI nạp bằng PUT dossiers/analyze vì chưa cấu hình AI.

- ☑ A49, A60–A62.
- ⚠ A48, A63, A64, U3, U10 — xem parity.

`npx tsc --noEmit` pass. `npm test`: 317 pass. `npx expo lint`: vẫn 3 error / 6 warning cũ.

## T6.8 — 2026-12-04

Tab Động cơ & lợi ích (thẻ đầu trang, tháp 6 tầng, dòng "Mối quan tâm" theo ngày, đề xuất AI). Sửa một lỗi đua: "Áp dụng gợi ý" lưu field và bỏ đề xuất cùng lúc làm mất field (web có cùng cách gọi).

- ☑ A67, A68. ⚠ A65, A66, U11.

## T6.10 — 2026-12-04

Tab Xu hướng quan hệ: biểu đồ (react-native-svg), thêm mốc, AI nhận xét, Lịch sắp tới / Lịch sử (ghi, sửa, xoá, tìm, lọc, chuyển sang Mốc sự kiện).

- ☑ A85, A88–A93. ⚠ A86 (web cũng không có), A87 (chưa có AI thật), A94 (chờ T6.16; thêm chuỗi historyUpcomingEmptyNoCreate vì câu của web nhắc nút Tạo lịch).
- Chưa thử: màn rộng, máy thật.

## T6.11 — 2026-12-04

Tab Chiến lược quan hệ: mục tiêu, ghi chú, hiện trạng, kế hoạch hành động, AI gợi ý. Thêm chuỗi strategyActionsEmptyNoEvent.

- ☑ A95, A96, A99, A100, A102, A103. ⚠ A97 (web không còn ô), A98 (form riêng thay Task của CRM), A101 (chờ T6.16).
- Các nút lưu bị khoá khi đang lưu để hai lần chạm liền không ghi đè nhau. Chưa thử: màn rộng, máy thật.

## T6.13 — 2026-12-04

Tab Tài liệu: danh sách, thêm (file, ảnh, link, bài báo, ghi chú, dán ảnh), sửa, xoá, ghim, tìm, lọc, tìm trên mạng, mốc sự kiện, bảng xem trước kết quả phân tích.

- Thử trên Expo web 375px + Supabase local; AI giả lập trong trình duyệt cho tìm trên mạng và phân tích. Chưa thử: dán ảnh, chọn PDF/Word, mở/tải trên máy thật, màn rộng.
- Sửa lỗi mất dữ liệu trong core (`fieldsFromSaved`, web cũng bị): hồ sơ có từ 2 `life_event` thì khi gộp đề xuất AI, mốc đầu bị đè. Thêm test, chạy `sync:core`. Web chưa sửa.
- Link ký của storage ở local trỏ `kong:8000` nên ảnh xem trước/ảnh đại diện không hiện trên máy local.

## T6.12 — 2026-12-04

Tab AI Quân Sư: một người, hội đồng, trước gặp, sau gặp, lịch sử phương án, phân tích tổng quát. `ScaSheet` thêm `tone="parchment"`.

- Thử trên Expo web 375px và 1280px + Supabase local. AI giả lập trong trình duyệt; lưu/mở/xoá phương án và ghi mốc lịch sử là ghi thật.
- ☑ A104, A105, A107, A114–A116. ⚠ A106, A108–A113 (chưa thử AI thật).
- Chưa thử: máy thật, "Phân tích tổng quát" khi có nội dung tư vấn.

## T6.9 — 2026-12-04

Tab Mạng lưới quan hệ: bản đồ 8 vai trò, danh sách người, người được nhắc, ghi chú từng người, gộp trùng, AI gộp & dọn.

- Thử trên Expo web 375px + Supabase local; AI dọn dẹp giả lập trong trình duyệt, lưu là ghi thật.
- Sửa: khối chọn vai trò tràn ngang; gộp/dọn người duy nhất của một vai trò để lại dòng rỗng làm server trả 400 (web dùng cùng core, đọc code thì cũng bị; không sửa web).
- ⚠ A69, A72, A77, A80, A82, A84. ☐ A81 (chờ Quick Add T6.2).
- Chưa thử: máy thật, chụm 2 ngón, khung rộng, AI điền ghi chú, mở người đã có hồ sơ.

## Deploy backend — 2026-12-04

Theo yêu cầu của chủ dự án, vào project `cwzjzblkjbnzyywxowgw` (production).

- Sao lưu trước: `tmp/db-backup-predeploy-20261204-1615/` (không commit). Đã chạy thử trên bản chép local trước.
- Đã áp dụng 4 migration `20261204*` và deploy `sca-api`. 37 hồ sơ cũ → 6 hồ sơ Smart + 31 contact Sources.
- Kiểm: không token → 401, preflight 204, số dòng khớp bản chạy thử. Chưa thử request có đăng nhập.
- Các màn còn dùng schema cũ (`lib/api.ts`, `lib/sourceHub.ts`) và APK cũ không còn chạy đúng cho tới khi port xong.
- Chưa đặt secret Google (`GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`).

## 2026-12-04 — Ổn định sau deploy (ưu tiên chạy được, không thêm tính năng)

Màn cũ gọi cột `stage` / bảng `sca_threads` không còn. Đã làm:
- Ẩn tab Danh bạ, Tin nhắn và nút "Về Sources" (`lib/sca/features.ts`) tới khi port xong.
- Tổng quan, Lịch gặp, form Thêm người (`/add`, mở lại từ tab Smart Contact) chuyển sang sca-api.
- Sửa lệch giờ cuộc hẹn (lưu giờ UTC vào ô giờ máy); lỗi AI hiện đúng thông báo của server.
- Ẩn công tắc Ngôn ngữ / Nhắc lịch trong Cài đặt vì bấm không đổi gì (T6.17).
- Thử trên web + Supabase local; chưa thử Android thật, chưa thử ghi trên production.

## 2026-12-05 — Mở lại Danh bạ + Tin nhắn
- Danh bạ chạy trên sca-api `/sai/*` (`lib/sca/sources.ts`): danh sách, chi tiết thêm/sửa/xóa, nâng Smart, quét trùng; nhấn giữ để chọn nhiều (chọn tất cả, xóa/nâng hàng loạt).
- Nhập CSV/VCF/Excel một lần qua `/sai/integrations/import`; ghi chú qua `/sai/notes`; scan lưu thành liên hệ.
- Google Contacts: token giữ trên máy chủ; route GET công khai `/sai/integrations/google/callback` chỉ chuyển `code` về app (state chỉ nhận `sca://`, `exp://`, localhost). Cần deploy sca-api + secret GOOGLE_CLIENT_ID/SECRET trước khi dùng trên bản thật.
- Tin nhắn: DM thật trên bảng `rooms` (`lib/sca/chat.ts`), realtime.
- Đã thử trên dữ liệu thật: tạo 3 liên hệ thử, sửa, chọn tất cả, xóa — đã dọn sạch. Chưa thử nâng Smart và Google trên bản thật.

## 2026-12-05 — Deploy sca-api cho Google Contacts
- Chủ dự án tự thêm secret `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` trên Supabase và redirect URI `.../functions/v1/sca-api/sai/integrations/google/callback` trên Google Cloud.
- Deploy `sca-api` (giữ `--no-verify-jwt`; app tự kiểm token). Kiểm tra: callback không tham số → 400, start không token → 401, "Kết nối Google" trả link accounts.google.com.
- 2026-12-05 (lần 2): deploy lại `sca-api` — đồng bộ Google đọc hết trang (tối đa 5000), import tối đa 5000 dòng/lần, cả hai bỏ qua người trùng (SĐT/email/tên+công ty) và trả `duplicates`; lỗi People API báo rõ lý do. Kiểm tra: route công khai 400, route cần đăng nhập 401, Danh bạ trên web tải 200.

## 2026-12-05 — AI bằng Gemini + deploy sca-api lần 3
- Chủ dự án tự dán key Gemini ở trang admin `/ai`, bật Gemini, chọn Gemini làm model của app, model `gemini-3.5-flash-lite` (`gemini-2.0-flash` và `gemini-2.5-flash` Google đã gỡ cho tài khoản mới).
- Sửa `_shared/ai.ts`: gửi lại `thoughtSignature` của Gemini 3 khi gọi tool (thiếu thì chatbot lỗi); câu báo lỗi AI chỉ đúng trang Admin → AI. Deploy lại `sca-api`.
- Kiểm tra trên web: AI thêm nhanh tách đúng tên/SĐT/công ty/chức vụ (không lưu); chatbot trả lời bình thường sau deploy.
- Admin: sửa 2 lỗi lint chặn `next build`, build production chạy được; chưa host.

## 2026-12-07 — Chat với Smart Contact theo SĐT hoặc email
- Người trong Smart Contact hiện ở Tin nhắn khi SĐT **hoặc** email của họ trùng một tài khoản app; khớp cả SĐT/email trong hồ sơ lẫn SĐT/email đăng nhập (trước đây chỉ khớp `profiles.phone`, mà chưa ai điền nên danh sách luôn trống). Email lấy từ bất kỳ trường nào của hồ sơ (vd "Email: …" trong ghi chú).
- Hàm mới `sca_user_ids_by_contacts` (migration `20261207090000`), sca-api `smart-message-peers` dùng hàm này.
- Sao lưu trước: `tmp/db-backup-predeploy-20261207-1046/` (không commit). Áp migration + deploy `sca-api` lên production.
- Kiểm tra: hàm có trên production; endpoint không token → 401; gọi hàm khi chưa đăng nhập → `[]`. Chưa thử danh sách Tin nhắn trên giao diện (trình duyệt trong app không mở được localhost lần này).
- Thấy anon vẫn có quyền EXECUTE trên 3 hàm tra cứu (Supabase cấp thẳng cho anon); cả 3 đã tự chặn khi chưa đăng nhập. Migration `20261207110000_sca_lookup_revoke_anon.sql` gỡ quyền anon — đã áp lên production cùng ngày: anon gọi → 401; authenticated + service_role vẫn gọi được (chỉ sca-api gọi, bằng phiên người dùng).
- 2026-12-07 (sau): một người nhiều SĐT khớp theo bất kỳ số nào — đọc mọi ô `phone`, tách số theo `,` `;` `/` xuống dòng, "hoặc"/"và", hoặc số viết liền chỉ cách khoảng trắng. Không lấy số trong ghi chú (dễ là số người khác). Deploy lại `sca-api`; endpoint không token → 401.
- 2026-12-07 (sau): chatbot chỉ lọc trùng trong Smart (`find_smart_duplicates` + `merge_smart_profiles`); bỏ `scan_source_duplicates`, `resolve_duplicate`, `ignore_duplicate` khỏi chatbot. Trùng trong Nguồn dùng nút Quét trùng ở màn Danh bạ. Deploy lại `sca-api`; `assistant` không token → 401.

## 2026-12-07 — Bắt buộc SĐT xác thực, nhiều số mỗi tài khoản; vá quyền sửa profiles
- Lỗ hổng: `GRANT UPDATE ON profiles TO authenticated` cho người dùng tự đổi `role` thành admin, tự xoá `disabled_at`, tự điền SĐT/email người khác để mạo danh trong chat. Migration `20261207140000_sca_user_phones.sql` gỡ quyền này (app không tự ghi profiles; admin ghi qua service role).
- Bảng `sca_user_phones` (một số thuộc một tài khoản, có số chính). Chỉ sca-api ghi, sau khi kiểm số vừa xác nhận OTP `phone_change` trên Supabase Auth; xác nhận số phụ xong thì đặt lại số đăng nhập về số chính. Người đăng ký bằng SĐT được chép sẵn (2 số).
- Khớp chat chỉ dùng số đã xác thực (mọi số của tài khoản) và email đã xác nhận; bỏ `profiles.phone/email`.
- sca-api: `GET/POST/DELETE /me/phones`. App: màn bắt buộc thêm SĐT sau đăng nhập (OTP WhatsApp), Cài đặt → "Số điện thoại của tôi" (tối đa 5).
- Sao lưu trước: `tmp/db-backup-predeploy-20261207-1338/` (không commit). Chạy thử trên Postgres dựng từ schema production (Supabase local không khởi động được: thiếu image postgrest v17.1).
- Kiểm tra production: authenticated không UPDATE được profiles; không tự ghi `sca_user_phones`; anon không gọi được hàm khớp; `/me/phones` không token → 401.
- Chưa thử: gửi/nhận OTP WhatsApp khi thêm số và việc đặt lại số đăng nhập (cần tài khoản thật + APK mới). Anon/authenticated còn quyền INSERT/DELETE cấp bảng trên profiles nhưng RLS không có policy nên bị chặn.
