# SCA parity checklist

Trạng thái: ☐ chưa có · ⚠ có nhưng lệch web (ghi lệch gì) · ☑ đúng như web.
Cursor: cập nhật cột "File mobile" + "Trạng thái" sau mỗi Task (xem `SCA_PORT_PLAN.md`). Không được để trống trạng thái.

Baseline T0.3 (2026-12-04), chưa port đúng web nên không có ☑.
A1–A160: ☑ 0 · ⚠ 83 · ☐ 77. U1–U38: ☑ 0 · ⚠ 22 · ☐ 16. C: ☑ 0 · ⚠ 24 · ☐ 93 (117 dòng).

Nguyên nhân lệch chung: app gọi Supabase trực tiếp, dossier một bảng có cột `stage`, counsel/library/strategy/quan hệ nhét vào `fields`, query key tự đặt, chữ trong `lib/strings.ts`, còn token xanh lá.

## T1.1 — Core đã chép

57 file + 50 test trong `lib/sca/core/` (kể cả `agent/`). Kèm `types.ts`, `constants.ts`, `fieldInput.ts`, `fieldSuggestions.ts`, `fieldSuggestionsEn.ts`, `assistantBridge.ts`, `i18n/core.ts`, `i18n/scaText.ts`, `i18n/scaModule.ts`. `npm test` chạy 50 test core. Chưa thay màn hình cũ (T1.2).

| ID | Mục | File mobile | Trạng thái | Ghi chú |
|---|---|---|---|---|
| P1.1 | `features/sca/core/**` | `lib/sca/core/` | ☑ | 57 file nguồn + 50 test, logic giữ nguyên |
| P1.2 | types, constants, fieldInput, fieldSuggestions, fieldSuggestionsEn, assistantBridge | `lib/sca/` | ⚠ | `assistantBridge` không gọi takeover chatbot của CRM; hàm đó để trống tới T6.14 |
| P1.3 | `i18n/core.ts`, `i18n/scaText.ts` | `lib/sca/i18n/` | ⚠ | `scaText` chỉ đọc `scaModule` (section `sca`). Chưa có dictionary + `window` của `locales/i18n`. `storeScaLang` vẫn dùng `window` như web |
| P1.4 | `locales/sections/scaModule.ts` | `lib/sca/i18n/scaModule.ts` | ☑ | Chép nguyên |
| P1.5 | Import `@/features/sca` | alias `@/*` trong `tsconfig.json` | ☑ | Core dùng import tương đối. Alias `@/*` trỏ về gốc app |
| P1.6 | Phụ thuộc smart-contact-ai / chat / lịch | `lib/sca/vendor/` | ⚠ | Chép phần thuần để test chạy: `scaStages`, `toolCatalog`, kiểu agent/tool, `dossierIdsOf`, parser Gemini, `getDmPeerUserId`. Bỏ gọi mạng Gemini, type lịch CRM, Room đầy đủ của chat CRM |

## T1.2 — App dùng core, đã xoá logic tự chế

Đã xoá `lib/person.ts`, `powerMap.ts`, `strategyPlan.ts`, `motiveNeeds.ts`, `motive.ts`, `portrait.ts`, `advisors.ts`, `advisorAnalyze.ts`, `counselHistory.ts`, `smartMessages.ts`, `duplicates.ts`, `promoteCheck.ts`, `mergeFields.ts`, `demo.ts`, `demoSeed.ts` và test đi kèm. `lib/strings.ts` giữ tới T5.4. Không còn import tới các file đã xoá.

| ID | Mục | File mobile | Trạng thái | Ghi chú |
|---|---|---|---|---|
| P2.1 | Danh sách, hồ sơ, động cơ, chiến lược, quân sư, chân dung | `lib/sca/core/*` | ☑ | Màn hình gọi core. Ghi field qua `editFieldAt` (`writeFields`) |
| P2.2 | Trùng và promote | `lib/sca/core/duplicates.ts`, `promoteCheck.ts`, `quality.ts` | ☑ | Cặp trùng theo tên/SĐT của web. Nhãn cảnh báo nằm ở sheet |
| P2.3 | Bản đồ quan hệ | `app/power-map.tsx` | ⚠ | Vẽ 8 slot bằng `allPowerNames`. Chưa phải canvas InlinePowerMap (T6.9) |
| P2.4 | Tin nhắn | `app/(app)/messages.tsx` | ⚠ | Vẫn DM theo dossier. Core `smartMessages` là phòng CRM khớp số ĐT — để T6.15 |
| P2.5 | Lịch sử quân sư | `components/tabs/CounselPane.tsx` | ⚠ | Prompt/parser là `advisorCounsel`. Bản đã lưu vẫn JSON field `counsel_plans` vì chưa có bảng `sca_advisor_plans` |
| P2.6 | Demo | `scripts/seedDossiers.ts` | ☑ | App không còn chế độ demo. Script bootstrap giữ dữ liệu mẫu |

## T2.1 — Schema SCA trên Supabase local

Migration `supabase/migrations/20261204120000_sca_web_schema.sql`. Đã `npx supabase start` và `npx supabase db reset` trên local (`127.0.0.1:54322`). Không `db push`, không đụng project thật. Không có `sca_owner_copies`, `sca_sync_peers`, `superadmin_copy_sca_owner`, `check_profile_access`. Cột `stage` giữ tới T2.3.

| ID | Mục | File mobile | Trạng thái | Ghi chú |
|---|---|---|---|---|
| P3.1 | `sca_dossiers` thêm `source_key`, `ai_analysis` | migration T2.1 | ☑ | Unique `(owner_id, source_key)` khi `source_key` không null |
| P3.2 | `sca_smart_profiles`, quality checks, merge history | migration T2.1 | ☑ | Status web gồm cả `smart_archived` |
| P3.3 | `sca_advisor_plans` | migration T2.1 | ☑ | `authenticated` không có UPDATE |
| P3.4 | `sca_network_notes`, `sca_library_items` | migration T2.1 | ☑ | RLS owner |
| P3.5 | `sca_ui_translations` + `language` 7 mã | migration T2.1 | ☑ | Đọc: mọi user đăng nhập. Ghi: service role |
| P3.6 | RPC phone + quick search | migration T2.1 | ⚠ | Phone dùng `profiles.disabled_at` vì app không có `status`/`blocked`. View `sca_directory` tạm đã được T2.2 thay bằng danh bạ Sources |
| P3.7 | Bucket `sca-files` | migration T2.1 + T2.2 | ☑ | Private, 50MB, mime như web. Path thư viện `{owner}/library/{dossier}/…` và file contact `{owner}/{uuid}.ext` |

## T2.2 — Danh bạ Sources và bảng smart-contact-ai

Migration `supabase/migrations/20261204140000_sca_sources_directory.sql`. Đã `npx supabase db reset` trên local (`127.0.0.1:54322`). Không `db push`. Giữ `profiles`, `ai_providers`, `ai_usage`, `app_settings`, `sca_meetings`, `sca_google_accounts`, `sca_threads`, `sca_messages` (chat cũ để T2.3).

| ID | Mục | File mobile | Trạng thái | Ghi chú |
|---|---|---|---|---|
| P4.1 | `sca_contacts` | migration T2.2 | ☑ | Cột web của contact cá nhân, kể cả `source_kind`, `source_account`, import row |
| P4.2 | View `sca_directory` | migration T2.2 | ⚠ | Chỉ contact `external` của chủ sở hữu. Bỏ nhánh nhân viên nội bộ (`profiles`), `pending_profiles`, vòng đời HR, `sca_directory_full`. App không có tenant |
| P4.3 | Overlay | migration T2.2 | ⚠ | Đọc được overlay `owner_id` null. Không cho user ghi overlay cả công ty — không có thư mục dùng chung |
| P4.4 | Visibility `company` | migration T2.2 | ⚠ | Cột và check giữ như web. Policy chỉ `owner_id = auth.uid()`. Không chia sẻ contact trong công ty vì không có tenant |
| P4.5 | Trùng: suggestions, bỏ qua, gộp | migration T2.2 | ⚠ | Bỏ qua là `status = ignored`, không có bảng dismiss riêng. `sca_find_duplicates` chỉ khớp SĐT/email. Không quét vector vì không có `sca_embeddings` |
| P4.6 | Interactions, follow-ups | migration T2.2 | ☑ | RLS chủ sở hữu |
| P4.7 | Groups, members, tags | migration T2.2 | ☑ | Nhóm tay/thông minh, preset customer/partner/friend/vip, thành viên theo `source` + `source_ref` |
| P4.8 | Relations, lists, tier drafts, layout, graph, path | migration T2.2 | ⚠ | Bảng và RPC có. `sca_relation_graph` chỉ gắn tên contact `external` của mình, không đọc hồ sơ nhân sự |
| P4.9 | `sca_notes` + `sca_contact_notes` | migration T2.2; `lib/sourceHub.ts` | ⚠ | Thêm `content`, `rows`, `entry_mode`, `sync_status` như web và giữ cột `body` để màn ghi chú hiện tại còn ghi. `sca_list_contact_notes.ai_indexed` luôn false vì không có bảng embedding |
| P4.10 | Import batches + bucket `sca-imports` | migration T2.2 | ⚠ | Bảng và bucket như web, kể cả `paused`. Không có `sca_claim_import_batch`, `sca_bulk_insert_import_contacts`, `sca_refresh_import_batch_progress`, `sca_take_import_batch_queue` vì các hàm đó đếm `sca_embeddings` / `sca_index_queue` |
| P4.11 | `sca_integrations` | migration T2.2 | ☑ | Nhiều tài khoản Google (`google_sub`). Token plaintext như web, chỉ chủ sở hữu đọc được |
| P4.12 | `sca_google_accounts` mã hoá token | migration T2.2 + T3.3 | ☑ | T3.3 đã DROP cột plaintext trên `sca_google_accounts` và `sca_integrations`. Chỉ còn ciphertext. Sync ở edge |
| P4.13 | Chat AI `sca_chat_sessions` / `sca_chat_messages` | migration T2.2 | ☑ | Kèm `proposal`, `action`, `agent_result` |
| P4.14 | DM `rooms` / `room_participants` / `room_messages` | migration T2.2 | ⚠ | Chỉ phòng `dm` giữa user app (`dm_{id}_{id}`), `create_room` bắt `auth.uid()`. Bỏ nhóm, task, kế toán, ghim, reaction, file đính kèm, trạng thái đã xem — đó là chat CRM |
| P4.15 | Storage `sca-files` file contact | migration T2.2 | ☑ | Policy cho `{owner}/{uuid}.ext` như web, vẫn cho `{owner}/library/{dossier}/…` |
| P4.16 | Bỏ CRM | migration T2.2 | ⚠ | Không tenant, không HR, không nhân viên nội bộ, không superadmin, không `pending_profiles` |

## T2.3 — Chuyển dữ liệu cũ

Migration `supabase/migrations/20261204180000_sca_legacy_data.sql`. Seed kiểu cũ: `scripts/seedLegacyDossiers.ts` (An/Bình lấy từ `scripts/seedDossiers.ts`). Không `db push`. Log: `sca_legacy_migration_log` (thêm cột `source_ref`).

## T2.3b — Giữ hội thoại cũ

Sửa cùng file migration. Không DROP `sca_threads` / `sca_messages`: đổi tên thành `sca_legacy_threads` / `sca_legacy_messages`, bật RLS chỉ chủ sở hữu (`authenticated` và `owner_id = auth.uid()`), bỏ trigger `sca_messages_touch_thread`, `sca_threads_updated_at` và hàm `sca_touch_thread_on_message`. Cuộc hẹn trỏ hồ sơ Source: nếu khớp contact thì ghi `source_ref` (id contact) vào log trước khi `dossier_id` về null.

Đã chạy local: `db reset --version 20261204140000 --no-seed` + `npx tsx scripts/seedLegacyDossiers.ts` + `migration up` + `scripts/assertLegacyMigration.sql` (pass). Chạy lại file migration trên DB đã chuyển: dữ liệu còn, assert pass. `db reset --no-seed` đầy đủ trên DB trống: dossiers 0, legacy threads 0, legacy messages 0, skip 0, không còn cột `stage`, không còn bảng tên cũ. Không `db push`.

Trên seed: trước `sca_dossiers` 6 (source 3, smart 3), `sca_threads` 2, `sca_messages` 3. Sau: dossiers 3, contacts 3, profiles 3, advisor plans 4, library 5, relations 1, interactions 3, follow-ups 1, `sca_legacy_threads` 2, `sca_legacy_messages` 3, rooms 0. Meeting Mai: `dossier_id` null, log `meeting_source_ref` với `source_ref` = id contact Mai.

| ID | Mục | File mobile | Trạng thái | Ghi chú |
|---|---|---|---|---|
| P4.17 | Làm lại vector search (pgvector + sca_embeddings + sca_match_contacts) ở T3.3 | `supabase/migrations/20261204220000_sca_vector_google_tokens.sql` | ⚠ | Extension `vector` trong schema `extensions`. Bảng `sca_embeddings` (1536), `sca_index_queue`, `sca_index_state`. RPC `sca_match_contacts(vector, int, float, uuid)` giới hạn 200. Không có `sca_ai_models`: cột `model_key` text. Trigger chỉ trên `sca_contacts` (không HR). `db reset --no-seed` sạch, `scripts/assertVector.sql` pass, gọi hàm trả 0 dòng |
| P4.18 | `stage=source` → `sca_contacts` | migration T2.3 | ☑ | 3 hồ sơ Source thành 3 contact, cùng id. Ngày sinh không đọc được thì để trống và ghi log |
| P4.19 | `stage=smart` → dossier + `sca_smart_profiles` | migration T2.3 | ☑ | Đang dùng: `smart_active`. Đã archive: `smart_archived` và `data_status=discarded`. `source_ref` là id dossier vì hồ sơ smart cũ không có dòng Sources |
| P4.20 | `counsel_*` → `sca_advisor_plans` | migration T2.3 | ☑ | Lịch sử `counsel_plans` thành từng dòng. Bản đang mở trùng lịch sử thì không thêm lần nữa. Quân sư không nhận thì dùng `gia_hu` và ghi log |
| P4.21 | `library_doc` → `sca_library_items` | migration T2.3 | ☑ | Link và ghi chú chuyển. File chỉ có đường dẫn máy (`file://`, `C:\…`) bỏ và ghi log. Ghi chú của hồ sơ Source ghi vào `notes` của contact |
| P4.22 | `source_relation` → `sca_contact_relations` | migration T2.3 | ⚠ | Chỉ khi cả hai tên là contact Source. Tên chỉ có trên dossier smart, hoặc không có trong danh bạ, thì ghi log và không tạo dòng |
| P4.23 | `interaction` / `upcoming` giữ format web | migration T2.3 | ☑ | Hồ sơ smart giữ trong `fields`: `Ngày: dd/mm/yyyy` rồi `Loại: <kind>`. Hồ sơ Source không còn dossier nên lịch sử sang `sca_interactions`, việc sắp tới có ngày sang `sca_follow_ups` |
| P4.24 | Bỏ `stage`; hội thoại cũ sang bảng legacy | migration T2.3b | ⚠ | Đã drop `stage`. `sca_threads` / `sca_messages` đổi tên `sca_legacy_threads` / `sca_legacy_messages` (seed: 2 thread, 3 message, đúng body), RLS owner-only, không còn trigger cũ, không copy sang `rooms`. App vẫn đọc tên bảng cũ tới T6.15 nên màn tin nhắn chưa mở hội thoại này. Cuộc hẹn Source khớp contact thì log `source_ref` (Mai) |

## T3.1 — Khung edge function sca-api

`supabase/functions/sca-api` (Hono 4, basePath `/sca-api`). `npm run sync:core` chép `lib/sca/core` + `types.ts` + `constants.ts` sang `supabase/functions/_shared/sca` và thêm đuôi `.ts`. Core còn import `fieldInput`, `fieldSuggestions`, `i18n`, `vendor` nên script chép luôn các file đó, kèm `vendor/toolCatalog.ts` và `vendor/geminiSearch.ts` (70 file, không chép `*.test.ts`). Không sửa tay thư mục sinh ra. Lớp AI: `supabase/functions/_shared/ai.ts`, đọc `ai_providers` / `app_settings.extract_provider`, giải mã bằng `AI_KEY_SECRET`, ghi `ai_usage`. Không có model chat → 503. Lỗi model (HTTP 401 của nhà cung cấp) → 502. Test Deno giả `fetch`, không hardcode key thật.

Đã `npx supabase functions serve sca-api --no-verify-jwt` (local). `GET /functions/v1/sca-api/dossiers` không kèm Bearer trả 401 `{"error":"Phiên đăng nhập hết hạn. Đăng nhập lại rồi thử lại."}`.

| ID | Mục | File mobile | Trạng thái | Ghi chú |
|---|---|---|---|---|
| P5.1 | Hono + auth 401 giống `SCA_UNAUTH_JSON` | `supabase/functions/sca-api/app.ts`, `auth.ts`, `index.ts` | ☑ | Đã gọi local serve. `verify_jwt` tắt để thân 401 là của app |
| P5.2 | Tài khoản khóa | `supabase/functions/sca-api/auth.ts` | ⚠ | Web gọi `check_profile_access`. App không có RPC đó. Dùng `profiles.disabled_at`: có thì 403 `profile_blocked`, lỗi đọc thì 503 |
| P5.3 | `npm run sync:core` | `scripts/syncScaCore.ts`, `supabase/functions/_shared/sca/**` | ☑ | 70 file. Import tương đối có đuôi `.ts`. `zod` thành `npm:zod@4.4.3` |
| P5.4 | `runStage`, `dispatchChat`, `dispatchToolChat`, `dispatchVisionExtract`, `requireSmartContactChatStage` | `supabase/functions/_shared/ai.ts` | ⚠ | Hành vi stage/fallback/usage theo web nhưng provider là 3 dòng `ai_providers` (openai/gemini/anthropic), không có bảng `sca_ai_models`. Hono nạp từ `https://esm.sh/hono@4.6.15` (4.6.14 chưa export `ContentfulStatusCode`) vì `npm:hono` trần khiến Deno test cài cả cây phụ thuộc Expo. Không in key |
| P5.5 | Route nghiệp vụ `/dossiers`, `/extract`, … | `supabase/functions/sca-api/routes/**`, `server/**` | ☑ | Đủ path/method trong plan T3.2. `GET /photo` trả `{url}` (không 302). Chi tiết lệch ở mục T3.2 |

## T3.2 — Route nghiệp vụ sca-api

Cùng path, method, body, mã lỗi với `app/api/sca`. Giới hạn số lượng giữ trong core đã sync (source 8000, field 500, list 100, delete/demote 40, promote 50, import 1000 batch 40, …). `deno check` + `deno test --allow-env --allow-net --allow-read` (không `--no-check`): 11 pass.

| ID | Mục | File mobile | Trạng thái | Ghi chú |
|---|---|---|---|---|
| P5.5a | Dossier GET/POST/PATCH, favorite, pin, delete, demote, import, proposals | `routes/dossiers.ts` | ☑ | Giữ từ lượt trước, thêm analyze + promote |
| P5.5b | `GET/POST/PUT /dossiers/analyze` | `routes/dossiers.ts`, `server/analyzeDossier.ts` | ☑ | 404 hồ sơ, 422 tài liệu chọn chưa có chữ, 503 chưa có model, 502 lỗi model |
| P5.5c | `POST /dossiers/promote` | `server/promoteFromDirectory.ts` | ☑ | Đọc `sca_directory` |
| P5.5d | `POST /extract`, `/assistant`, `/search`, `/opportunity` | `routes/extract.ts`, `assistant.ts`, `search.ts`, `opportunity.ts` | ☑ | Assistant: 22 write tool thành thẻ, chưa ghi DB |
| P5.5e | Library GET/POST/PATCH/DELETE | `routes/library.ts`, `server/libraryRepo.ts`, `summarizeLibrary.ts`, `setAvatar.ts`, `pageDate.ts` | ☑ | PDF qua `esm.sh/unpdf@1.6.2`. Tìm web Gemini grounding |
| P5.5f | network-notes, network-cleanup, mention-split, relation-trend | `routes/lookup.ts`, `network-cleanup.ts`, `mention-split.ts`, `relation-trend.ts` | ☑ | Nhãn quan hệ lấy từ `i18n/scaModule.ts` |
| P5.5g | meeting-brief, meeting-history | `routes/meeting-brief.ts`, `meeting-history.ts` | ☑ | Lịch sử Source ghi `sca_interactions` |
| P5.5h | advisor analyze/plan/suggest/council/after/plans | `routes/advisor.ts` | ☑ | |
| P5.5i | `GET/POST /i18n` | `routes/i18n.ts`, `server/i18nCatalog.ts` | ☑ | Catalog từ sca + smartContact + nhãn nav `sca*` |
| P5.5j | `GET /photo` | `routes/photo.ts` | ☑ | `{url}` signed URL, không redirect 302 |
| P5.5k | user-by-phone, smart-profiles, smart-message-peers | `routes/lookup.ts` | ☑ | |
| P5.5l | Nhóm thông minh theo câu chữ / `sca_directory_full` | `server/directoryRepo.ts`, `server/embedQuery.ts` | ⚠ | Không có view `sca_directory_full` (P4.2): đọc `sca_directory`. Nhóm smart có `ai_query` gọi `embedQuery` rồi `sca_match_contacts`. Không có model embedding thì khớp rỗng. Rule có cấu trúc vẫn lọc |
| P5.5m | Ghi chú cá nhân cho `find_common` | `server/userNotes.ts` | ⚠ | Web đọc bảng `notes`. App đọc `sca_notes` (`owner_id`, `content`) |

## T4.1 — Client HTTP

| ID | Mục | File mobile | Trạng thái | Ghi chú |
|---|---|---|---|---|
| P6.1 | `scaFetch` gắn Bearer, parse `{error}` | `lib/sca/http.ts` | ☑ | 401 đăng xuất. 403 giữ chữ server. 503 rỗng → "AI chưa cấu hình". Kèm header `apikey` để gateway nhận request |

## A — Module /sca (160 hành động)

### S1 People list

| ID | Hành động | File web | File mobile | Trạng thái | Ghi chú |
|---|---|---|---|---|---|
| A1 | Tìm theo chữ | `dossierMatchesQuery` (name, alias, phone, title, company, sector, birth_date) — `C\PeopleList.tsx` | components/sca/PeopleList.tsx; components/sca/PeopleMobileList.tsx; components/sca/PeopleDesktopList.tsx | ☑ | Kiểm trên Expo web + Supabase local: tìm theo công ty |
| A2 | Tìm bằng giọng nói | `C\ScaMic.tsx` |  | ☐ | Chưa có ScaMic: cần thư viện nhận giọng nói và development build |
| A3 | Xoá ô tìm | `C\PeopleMobileList.tsx`/`PeopleDesktopList.tsx` | components/sca/PeopleList.tsx; components/sca/PeopleMobileList.tsx; components/sca/PeopleDesktopList.tsx | ☑ | Kiểm trên Expo web + Supabase local |
| A4 | Chip lọc `SCA_LIST_FILTERS`: all, recent (14 ngày), favorite, company; sắp xếp `sortDossiers` (ghim trước, mới nhất) | features/sca/components/PeopleList.tsx | components/sca/PeopleList.tsx; components/sca/PeopleMobileList.tsx; components/sca/PeopleDesktopList.tsx | ☑ | Kiểm trên Expo web + Supabase local: chip Yêu thích, Công ty; người ghim lên đầu. Dữ liệu test đều mới nên chip Gần đây chưa phân biệt được |
| A5 | Mở người | `goPerson` | app/(app)/smart.tsx; app/sca/[id].tsx | ☑ | Kiểm trên Expo web + Supabase local: bấm vào người mở /sca/<id>; id không tồn tại về danh sách |
| A6 | Thêm thủ công | `scaNewPersonHref` → `startManual` |  | ☐ | Chờ form người mới (T6.4); chưa hiện nút |
| A7 | "AI thêm nhanh" | mở Smart Input sheet |  | ☐ | Chờ Smart Input (T6.3); chưa hiện nút |
| A8 | Quick add | `openQuickAdd` |  | ☐ | Chờ Quick Add (T6.2); chưa hiện nút |
| A9 | Gọi điện | `tel:` | components/sca/PeopleList.tsx; components/sca/PeopleMobileList.tsx; components/sca/PeopleDesktopList.tsx | ⚠ | Dùng tel:, chưa thử trên máy thật |
| A10 | Yêu thích bật/tắt (optimistic) | `H\useScaFavorite.ts` | hooks/sca/useScaFavorite.ts; components/sca/FavoriteStar.tsx | ☑ | Kiểm trên Expo web + Supabase local: POST dossiers/favorite 200, giữ sau khi tải lại |
| A11 | Ghim/bỏ ghim | `H\useScaPin.ts` | hooks/sca/useScaPin.ts | ☑ | Kiểm trên Expo web + Supabase local: POST dossiers/pin 200, menu đổi sang Bỏ ghim |
| A12 | Chia sẻ (copy text) | `dossierShareText` — `C\ShareContactSheet.tsx` | components/sca/ShareContactSheet.tsx | ⚠ | Kiểm trên Expo web + Supabase local: chữ copy đúng (clipboard giả lập). Chưa thử clipboard trên máy thật |
| A13 | Nhân bản (" (bản sao)") | `L\duplicateContact.ts` | lib/sca/client/duplicateContact.ts | ☑ | Kiểm trên Expo web + Supabase local |
| A14 | Menu ngữ cảnh (long-press) | `H\useRowContextMenu.ts` | hooks/sca/useRowContextMenu.ts; components/sca/PersonContextMenu.tsx | ⚠ | Nhấn giữ giả lập bằng chuột trên Expo web; chưa thử cảm ứng thật |
| A15 | Vào chế độ chọn nhiều | features/sca/components/PeopleList.tsx | components/sca/PeopleList.tsx; components/sca/PeopleMobileList.tsx; components/sca/PeopleDesktopList.tsx | ☑ | Kiểm trên Expo web + Supabase local |
| A16 | Chọn tất cả | features/sca/components/PeopleList.tsx | components/sca/PeopleList.tsx; components/sca/PeopleMobileList.tsx; components/sca/PeopleDesktopList.tsx | ☑ | Kiểm trên Expo web + Supabase local |
| A17 | Hàng loạt "Về Sources" (≤40, confirm) | `L\demoteToSource.ts` | lib/sca/client/demoteToSource.ts | ☑ | Kiểm trên Expo web + Supabase local: POST dossiers/demote 200 |
| A18 | Hàng loạt xoá (≤40, confirm liệt kê tên) | `L\deleteContacts.ts` | lib/sca/client/deleteContacts.ts | ☑ | Kiểm trên Expo web + Supabase local: POST dossiers/delete 200 |
| A19 | Đưa 1 người về Sources (confirm) | features/sca/lib/deleteContacts.ts | lib/sca/client/demoteToSource.ts | ☑ | Kiểm trên Expo web + Supabase local |
| A20 | Xoá 1 người | features/sca/lib/deleteContacts.ts | lib/sca/client/deleteContacts.ts | ☑ | Kiểm trên Expo web + Supabase local |
| A21 | Xuất JSON (`smart-contact-export` v1) | `SCA\core\contactsTransfer.ts` | components/sca/ContactsTransfer.tsx | ⚠ | Kiểm trên Expo web + Supabase local: file đúng format smart-contact-export v1. Bản máy (share sheet) chưa thử |
| A22 | Nhập JSON (batch 40, ≤1000, hiện created/skipped/failed) | `C\ContactsTransfer.tsx` | components/sca/ContactsTransfer.tsx | ⚠ | Kiểm trên Expo web + Supabase local: nhập 1, bỏ qua 3. Chưa thử chọn file trên máy; chưa thử >40 người |
| A23 | Thử lại khi lỗi tải | `refetch` | components/sca/PeopleList.tsx; components/sca/PeopleMobileList.tsx; components/sca/PeopleDesktopList.tsx | ⚠ | Đã viết, chưa dựng lỗi tải để thử |

### Quick Add

| ID | Hành động | File web | File mobile | Trạng thái | Ghi chú |
|---|---|---|---|---|---|
| A24 | Chọn đích: source / smart / both | features/sca/components/ScaQuickAddSheet.tsx |  | ☐ | Chưa Quick Add |
| A25 | Chip ngành `SCA_QUICK_SECTORS` | features/sca/components/ScaQuickAddSheet.tsx |  | ☐ | Chưa Quick Add |
| A26 | Lưu 1 người (validate alias hoặc họ tên, email hợp lệ; source→contacts, smart→dossiers, both→tạo source rồi promote) | features/sca/components/ScaQuickAddSheet.tsx |  | ☐ | Chưa Quick Add |
| A27 | Chế độ batch, thêm/xoá dòng (≤30) | features/sca/components/ScaQuickAddSheet.tsx |  | ☐ | Chưa Quick Add |
| A28 | Lưu batch | features/sca/components/ScaQuickAddSheet.tsx |  | ☐ | Chưa Quick Add |
| A29 | Mở contact vừa tạo | features/sca/components/ScaQuickAddSheet.tsx |  | ☐ | Chưa Quick Add |

### Smart Input

| ID | Hành động | File web | File mobile | Trạng thái | Ghi chú |
|---|---|---|---|---|---|
| A30 | Dán text | features/sca/components/SmartInputCard.tsx | app/smart-input.tsx | ⚠ | Gõ và dán text; không sheet, không pending draft |
| A31 | Gõ text | features/sca/components/SmartInputCard.tsx | app/smart-input.tsx | ⚠ | Gõ và dán text; không sheet, không pending draft |
| A32 | Đọc chính tả trực tiếp | features/sca/components/SmartInputCard.tsx |  | ☐ | Chưa đọc chính tả trực tiếp |
| A33 | Đính kèm tài liệu (text đọc local, PDF → scan/document) | features/sca/components/SmartInputCard.tsx |  | ☐ | Chưa đính kèm tài liệu / PDF → scan/document |
| A34 | Scan ảnh danh thiếp (scan/card) | features/sca/components/SmartInputCard.tsx | app/smart-input.tsx; app/source-scan.tsx; lib/api.ts | ⚠ | Scan ảnh tự chế; không POST scan/card của web |
| A35 | Chọn đích: người mới hoặc dossier có sẵn | features/sca/components/SmartInputCard.tsx | app/smart-input.tsx | ⚠ | Query id merge vào 1 dossier; không chọn người mới hoặc dossier có sẵn như sheet |
| A36 | Phân loại `extractScaDraft` (POST extract) | features/sca/components/SmartInputCard.tsx | lib/api.ts; supabase/functions/ai-extract | ⚠ | extractFields khác contract POST /api/sca/extract |
| A37 | Áp dụng preview `applyPreview` → `setPendingScaDraft`/`applyScaDraft` | features/sca/components/SmartInputCard.tsx | app/smart-input.tsx; lib/mergeFields.ts | ⚠ | Áp preview rồi saveDossier; không setPendingScaDraft / applyScaDraft |

### S2 Form người mới

| ID | Hành động | File web | File mobile | Trạng thái | Ghi chú |
|---|---|---|---|---|---|
| A38 | Sửa field (sửa hypothesis → thành fact) | features/sca/components/ManualForm.tsx | app/add.tsx | ⚠ | Sửa field phẳng; không hypothesis → fact |
| A39 | Chip gợi ý | features/sca/components/ManualForm.tsx |  | ☐ | Chưa chip gợi ý FieldSuggestions |
| A40 | Đổi section/tab | features/sca/components/ManualForm.tsx |  | ☐ | Chưa đổi section/tab trên form người mới |
| A41 | Thêm/xoá dòng lịch sử | features/sca/components/ManualForm.tsx |  | ☐ | Chưa thêm/xoá dòng lịch sử trên form mới |
| A42 | Thêm/xoá sự kiện đời | features/sca/components/ManualForm.tsx |  | ☐ | Chưa thêm/xoá sự kiện đời trên form mới |
| A43 | Thêm/xoá người được nhắc | features/sca/components/ManualForm.tsx |  | ☐ | Chưa thêm/xoá người được nhắc trên form mới |
| A44 | Xoá form (confirm) | features/sca/components/ManualForm.tsx |  | ☐ | Chưa xoá form (confirm) |
| A45 | Lưu (`hasRequiredIdentity`) | features/sca/components/ManualForm.tsx | app/add.tsx; lib/person.ts | ⚠ | Có hasRequiredIdentity; form không đủ field web |
| A46 | Về danh sách | features/sca/components/ManualForm.tsx | app/add.tsx | ⚠ | Back / replace sau lưu; không luồng startManual web |

### S3 Dossier header

| ID | Hành động | File web | File mobile | Trạng thái | Ghi chú |
|---|---|---|---|---|---|
| A47 | Back | features/sca/components/SavedDossier.tsx | app/sca/[id].tsx; components/sca/SavedDossier.tsx | ☑ | Kiểm trên Expo web + Supabase local. Nút back cứng Android chưa thử |
| A48 | Đổi tab / vuốt (<540px) | features/sca/components/SavedDossier.tsx | components/sca/ScaDossierShell.tsx; components/sca/ScaSwipeTabs.tsx | ⚠ | Kiểm trên Expo web + Supabase local: nút trước/sau, bảng chọn mục, vuốt (giả lập sự kiện chạm). Chưa vuốt thử trên máy thật; mới có 2/8 mục |
| A49 | Ẩn/hiện side nav (lưu `sca-nav-hidden`) | features/sca/components/SavedDossier.tsx | components/sca/ScaDossierShell.tsx | ☑ | Kiểm trên Expo web + Supabase local: ẩn, tải lại vẫn ẩn, hiện lại (AsyncStorage sca-nav-hidden) |
| A50 | Yêu thích | features/sca/components/SavedDossier.tsx | app/sca/[id].tsx; components/sca/SavedDossier.tsx | ☑ | Kiểm trên Expo web + Supabase local: POST dossiers/favorite 200 |
| A51 | Về Sources | features/sca/components/SavedDossier.tsx | app/sca/[id].tsx; components/sca/SavedDossier.tsx | ☑ | Kiểm trên Expo web + Supabase local: có confirm, POST dossiers/demote 200, về danh sách |
| A52 | "AI thêm nhanh" khoá theo người (chỉ tab profile) | features/sca/components/SavedDossier.tsx |  | ☐ | Chờ Smart Input (T6.3); chưa hiện nút |
| A53 | Phân tích AI 3 lựa chọn (dữ liệu hiện có / thêm thông tin / smart add) | features/sca/components/SavedDossier.tsx | components/sca/AnalyzeChoiceSheet.tsx | ⚠ | Mới 2/3 lựa chọn (Smart add chờ T6.3), chưa có mic. AI chưa cấu hình ở local nên chỉ thử được báo lỗi 503; chưa thử 'Thêm thông tin' |
| A54 | Xem preview phân tích, tick đề xuất, áp dụng (PUT analyze accept), nhảy tới tab đích | features/sca/components/SavedDossier.tsx | components/sca/AnalysisReviewSheet.tsx | ☑ | Thử với kết quả phân tích giả lập trong trình duyệt (máy local không có AI); lưu thật vào Supabase local |
| A55 | Chọn hình mẫu lịch sử (self/ai/confirmed) | features/sca/components/SavedDossier.tsx | components/sca/PortraitStrip.tsx; components/sca/PortraitPicker.tsx | ⚠ | Kiểm trên Expo web + Supabase local: chọn vai trò + hình mẫu rồi ghim. AI đoán chưa thử (chưa cấu hình AI) |

### Tab Profile

| ID | Hành động | File web | File mobile | Trạng thái | Ghi chú |
|---|---|---|---|---|---|
| A56 | Sửa inline (PATCH full fields) | features/sca/components/ProfileTab.tsx | components/sca/ProfileTab.tsx; components/sca/inline/InlineIdentityCard.tsx | ⚠ | Kiểm trên Expo web + Supabase local: lưu bằng Enter/nút, tự lưu khi mở dòng khác hoặc rời màn; bấm ra ngoài ô không tự lưu như web |
| A57 | Gọi điện | features/sca/components/ProfileTab.tsx | components/sca/ProfileTab.tsx; components/sca/inline/InlineIdentityCard.tsx | ⚠ | Dùng tel:, chưa thử trên máy thật |
| A58 | Lấy số điện thoại từ source contact | features/sca/components/ProfileTab.tsx | components/sca/inline/PhoneFromSource.tsx | ⚠ | Kiểm trên Expo web + Supabase local: 'Chọn từ Nguồn' chạy đúng. 'Lấy từ Nguồn' (người có liên kết Sources) chưa thử |
| A59 | Sửa điểm mạnh/hạn chế/ghi chú | features/sca/components/ProfileTab.tsx | components/sca/ProfileTab.tsx | ⚠ | Kiểm trên Expo web + Supabase local: sửa điểm mạnh và ghi chú cá nhân. Chưa thử sửa Hạn chế |

### Tab Personality

| ID | Hành động | File web | File mobile | Trạng thái | Ghi chú |
|---|---|---|---|---|---|
| A60 | Chấp nhận đề xuất AI | features/sca/components/PsychInbox.tsx | components/sca/tabs/AiProposalList.tsx | ☑ | Kiểm trên Expo web + Supabase local, với đề xuất nạp sẵn (AI chưa cấu hình): POST dossiers/proposals 200 |
| A61 | Sửa rồi chấp nhận | features/sca/components/PsychInbox.tsx | components/sca/tabs/AiProposalList.tsx | ☑ | Kiểm trên Expo web + Supabase local, với đề xuất nạp sẵn |
| A62 | Từ chối | features/sca/components/PsychInbox.tsx | components/sca/tabs/AiProposalList.tsx | ☑ | Kiểm trên Expo web + Supabase local, với đề xuất nạp sẵn |
| A63 | Sửa section tâm lý inline (8 section) | features/sca/components/PsychInbox.tsx | components/sca/PsychInbox.tsx; components/sca/inline/InlineFieldRow.tsx; components/sca/CommunicationProfile.tsx | ⚠ | Kiểm trên Expo web + Supabase local: sửa DISC/VAKAD + ghi chú, chọn gợi ý rồi lưu. Chưa có mic; chưa thử máy thật |
| A64 | Chấp nhận chip đoán/gợi ý (CommunicationProfile DISC/VAKAD chỉ đọc) | features/sca/components/PsychInbox.tsx | components/sca/FieldSuggestions.tsx; components/sca/AiGuessChip.tsx | ⚠ | Kiểm trên Expo web + Supabase local: nút + thêm gợi ý lưu ngay. Chip 'AI đoán' chưa thử (chưa có dữ liệu loại này); chạm không hiện trích dẫn |

### Tab Motive

| ID | Hành động | File web | File mobile | Trạng thái | Ghi chú |
|---|---|---|---|---|---|
| A65 | Gọi | features/sca/components/MotiveNeedsPyramid.tsx | components/sca/MotiveHeaderCard.tsx | ⚠ | Dùng tel:, chưa thử trên máy thật |
| A66 | Mở Zalo (`zaloHref`) | features/sca/components/MotiveNeedsPyramid.tsx | components/sca/MotiveHeaderCard.tsx | ⚠ | Mở zalo.me, chưa thử trên máy thật |
| A67 | Sửa tầng tháp nhu cầu + tag + note | features/sca/components/MotiveNeedsPyramid.tsx | components/sca/MotiveNeedsPyramid.tsx | ☑ | Expo web 375px + Supabase local: tick, ghi chú. Không có cột trục dọc ở màn rộng; đóng '⋯' bằng nút ‹ (web bấm ra ngoài) |
| A68 | Áp dụng gợi ý động lực AI (merge rồi reject proposals) | features/sca/components/MotiveNeedsPyramid.tsx | components/sca/panels/MotivePanel.tsx | ☑ | Với đề xuất nạp sẵn. Lưu xong mới bỏ đề xuất (web chạy song song, thử ở app thì mất dữ liệu) |

### Tab Relations

| ID | Hành động | File web | File mobile | Trạng thái | Ghi chú |
|---|---|---|---|---|---|
| A69 | Pan/pinch/drag canvas | features/sca/components/inline/InlinePowerMap.tsx | components/sca/power/PowerCanvas.tsx | ⚠ | Kéo, nút phóng to, toàn màn hình đã thử trên web; chụm 2 ngón chưa thử máy thật |
| A70 | Mở slot (8 slot: approver, respected, advisor, aligned, introducer, rival, trusted, influences; `above`→approver) | features/sca/components/inline/InlinePowerMap.tsx | components/sca/power/SlotPanel.tsx | ☑ | 8 vai trò; danh sách trượt từ dưới, màn rộng thì nằm cạnh |
| A71 | Thêm người vào slot | features/sca/components/inline/InlinePowerMap.tsx | components/sca/power/SlotPanel.tsx | ☑ | Gõ tên hoặc chọn từ danh bạ |
| A72 | Sửa người trong slot | features/sca/components/inline/InlinePowerMap.tsx | components/sca/power/PersonRow.tsx | ⚠ | Sửa tên người chưa có hồ sơ; chưa thử sửa người đã lưu |
| A73 | Xoá người khỏi slot | features/sca/components/inline/InlinePowerMap.tsx | components/sca/power/PersonRow.tsx | ☑ |  |
| A74 | Lưu bản đồ | features/sca/components/inline/InlinePowerMap.tsx | components/sca/panels/RelationsPanel.tsx | ☑ |  |
| A75 | Huỷ sửa | features/sca/components/inline/InlinePowerMap.tsx | components/sca/panels/RelationsPanel.tsx | ☑ |  |
| A76 | Thêm người được nhắc | features/sca/components/inline/InlinePowerMap.tsx | components/sca/power/MentionTools.tsx | ☑ |  |
| A77 | Sửa/xoá người được nhắc | features/sca/components/inline/InlinePowerMap.tsx | components/sca/power/MentionTools.tsx | ⚠ | Sửa đã thử; xoá chưa thử |
| A78 | Đưa người được nhắc vào slot | features/sca/components/inline/InlinePowerMap.tsx | components/sca/power/MentionTools.tsx | ☑ |  |
| A79 | Gộp 2 người (`networkMerge.ts`) | features/sca/components/inline/InlinePowerMap.tsx | components/sca/power/MergeSheet.tsx | ☑ | Sửa lỗi dòng vai trò rỗng làm server từ chối lưu |
| A80 | AI dọn dẹp (network-cleanup) | features/sca/components/inline/InlinePowerMap.tsx | components/sca/power/CleanupSheet.tsx | ⚠ | Đúng API network-cleanup; thử bằng phản hồi AI giả, lưu thật |
| A81 | Tạo contact từ tên (quick add điền sẵn, 1 hoặc nhiều) | features/sca/components/inline/InlinePowerMap.tsx |  | ☐ | Ẩn nút tạo contact từ tên cho tới khi có Quick Add (T6.2) |
| A82 | Mở dossier người đã biết | features/sca/components/inline/InlinePowerMap.tsx | components/sca/power/SlotPanel.tsx | ⚠ | Chưa thử với người đã có hồ sơ |
| A83 | Sửa network notes (highlight, resources, note, company, title, sector, phone | PUT network-notes) | components/sca/power/PersonNotes.tsx | ☑ | AI điền hộ chưa thử; chưa có Smart Add và mic |
| A84 | Kéo giãn độ rộng list (lưu storage); tên được tách tự động `useMentionSplit` | features/sca/components/inline/InlinePowerMap.tsx | components/sca/power/PowerResources.tsx | ⚠ | Kéo vạch chia (≥680px) và useMentionSplit chưa thử |

### Tab History

| ID | Hành động | File web | File mobile | Trạng thái | Ghi chú |
|---|---|---|---|---|---|
| A85 | Thêm mốc thân thiết | features/sca/components/HistoryPane.tsx | components/sca/history/RelationMilestoneSheet.tsx | ☑ | Expo web 375px + Supabase local. Ngày gõ tay dd/mm/yyyy (chưa có bộ chọn ngày) |
| A86 | Sửa mốc | features/sca/components/HistoryPane.tsx |  | ⚠ | Web không có đường vào sửa mốc (SavedDossier chỉ nối nút thêm) nên app cũng không có |
| A87 | "AI phân tích" xu hướng (relation-trend, lưu dòng `#ai/`) | features/sca/components/HistoryPane.tsx | components/sca/history/RelationTimelineBoard.tsx | ⚠ | Gọi đúng endpoint, hiện lỗi khi chưa cấu hình AI; chưa thử với AI thật. App ghi nhận xét lên dữ liệu mới nhất |
| A88 | Thêm tương tác (meet/call/message/email/other) | features/sca/components/HistoryPane.tsx | components/sca/history/HistoryBoard.tsx | ☑ | Expo web + Supabase local |
| A89 | Sửa | features/sca/components/HistoryPane.tsx | components/sca/history/HistoryBoard.tsx | ☑ |  |
| A90 | Xoá | features/sca/components/HistoryPane.tsx | components/sca/history/HistoryBoard.tsx | ☑ | Không hỏi lại, giống web |
| A91 | Tìm tương tác | features/sca/components/HistoryPane.tsx | components/sca/history/HistoryBoard.tsx | ☑ |  |
| A92 | Lọc theo loại | features/sca/components/HistoryPane.tsx | components/sca/history/HistoryBoard.tsx | ☑ |  |
| A93 | Chuyển tương tác sang sự kiện đời | features/sca/components/HistoryPane.tsx | components/sca/panels/HistoryPanel.tsx | ☑ | Một lần lưu, giữ ngày và nội dung |
| A94 | Tạo sự kiện lịch từ cuộc gặp sắp tới | features/sca/components/HistoryPane.tsx | components/sca/history/UpcomingMeetings.tsx | ⚠ | Ẩn nút tạo/sửa lịch tới khi có màn cuộc gặp (T6.16); lịch đã có và việc từ Chiến lược vẫn hiện |

### Tab Strategy

| ID | Hành động | File web | File mobile | Trạng thái | Ghi chú |
|---|---|---|---|---|---|
| A95 | Chọn mục tiêu (acquaint, maintain, business, partner, learn, other) | features/sca/components/StrategyPlanBoard.tsx | components/sca/strategy/StrategyPlanBoard.tsx | ☑ | Expo web 375px + Supabase local |
| A96 | Trạng thái quan hệ (new, met, cooperating, close) | features/sca/components/StrategyPlanBoard.tsx | components/sca/strategy/StrategyDirection.tsx | ☑ | Như web hiện tại: hiện trạng đọc từ Xu hướng quan hệ, không chọn tay (trạng thái cũ chỉ hiện khi chưa có mốc) |
| A97 | Sửa "mình cho"/"họ cho" | features/sca/components/StrategyPlanBoard.tsx |  | ⚠ | Web hiện tại không còn ô 'mình cho / họ cho' trên màn; dữ liệu vẫn được giữ khi lưu |
| A98 | Thêm hành động (task/event, có ngày) | features/sca/components/StrategyPlanBoard.tsx | components/sca/strategy/StrategyPlanBoard.tsx | ⚠ | Web mở form Task của CRM; app dùng form tên + ngày (ngày để trống tự lấy dịp, ví dụ sinh nhật) |
| A99 | Sửa/xoá hành động | features/sca/components/StrategyPlanBoard.tsx | components/sca/strategy/ActionRow.tsx | ☑ | Sửa ngày, đổi loại/trạng thái, xoá; sửa tên chưa bấm thử |
| A100 | Chạm trạng thái xoay todo→doing→done | features/sca/components/StrategyPlanBoard.tsx | components/sca/strategy/ActionRow.tsx | ☑ | Điện thoại: đổi trong menu ⋯ (giống web hẹp) |
| A101 | Tạo sự kiện lịch | features/sca/components/StrategyPlanBoard.tsx |  | ⚠ | Ẩn nút Tạo lịch hẹn tới khi có màn cuộc gặp (T6.16) |
| A102 | Áp dụng kế hoạch AI gợi ý | features/sca/components/StrategyPlanBoard.tsx | components/sca/strategy/StrategyDirection.tsx | ☑ | Với đề xuất nạp sẵn; 'Áp dụng định hướng' chưa bấm thử |
| A103 | Mở timeline | features/sca/components/StrategyPlanBoard.tsx | components/sca/panels/StrategyPanel.tsx | ☑ |  |

### Tab Quân sư

| ID | Hành động | File web | File mobile | Trạng thái | Ghi chú |
|---|---|---|---|---|---|
| A104 | Chọn mode (single, council, prep, after) | features/sca/components/advisor/AdvisorTab.tsx | components/sca/panels/AdvisorPanel.tsx | ☑ | 4 chế độ; ≥832px danh sách quân sư nằm cạnh trang |
| A105 | Chọn 1 trong 12 quân sư (mặc định gia_hu) | features/sca/components/advisor/AdvisorTab.tsx | components/sca/advisor/AdvisorPicker.tsx | ☑ | Điện thoại chọn trong bảng trượt; lý do AI gợi ý hiện dưới tên (không có hover) |
| A106 | Phân tích 5 bước | features/sca/components/advisor/AdvisorTab.tsx | components/sca/advisor/AdvisorSteps.tsx | ⚠ | Đúng API advisor/analyze; local chưa cấu hình AI nên thử bằng phản hồi giả |
| A107 | Thêm ghi chú riêng vào bước | features/sca/components/advisor/AdvisorTab.tsx | components/sca/advisor/AdvisorSteps.tsx | ☑ | Ghi chú đi kèm khi tạo kế hoạch |
| A108 | Tạo kế hoạch | features/sca/components/advisor/AdvisorTab.tsx | components/sca/advisor/AdvisorPlan.tsx | ⚠ | Đúng API advisor/plan; chưa thử AI thật |
| A109 | AI gợi ý quân sư | features/sca/components/advisor/AdvisorTab.tsx | components/sca/advisor/AdvisorPicker.tsx | ⚠ | Đúng API advisor/suggest; chưa thử AI thật |
| A110 | Hội đồng 2–3 người (mặc định gia_hu + ton_quyen) | features/sca/components/advisor/AdvisorTab.tsx | components/sca/advisor/AdvisorCouncilPanel.tsx | ⚠ | Đúng API advisor/council; chưa thử AI thật |
| A111 | Kế hoạch hội đồng | features/sca/components/advisor/AdvisorTab.tsx | components/sca/advisor/AdvisorCouncilPanel.tsx | ⚠ | Đúng API advisor/council/plan; chưa thử AI thật |
| A112 | Brief chuẩn bị gặp + copy | features/sca/components/advisor/AdvisorTab.tsx | components/sca/advisor/AdvisorPrepPanel.tsx | ⚠ | Thời điểm gõ dd/mm/yyyy hh:mm; copy bằng expo-clipboard; chưa thử AI thật |
| A113 | Ghi chú sau gặp (tuỳ chọn thêm thành dòng lịch sử) | features/sca/components/advisor/AdvisorTab.tsx | components/sca/advisor/AdvisorAfterPanel.tsx | ⚠ | Ghi mốc vào lịch sử đã thử ghi thật; phần AI đọc buổi gặp chưa thử AI thật |
| A114 | Lưu kế hoạch | features/sca/components/advisor/AdvisorTab.tsx | components/sca/panels/AdvisorPanel.tsx | ☑ | Lưu thật vào sca_advisor_plans (local) |
| A115 | Mở danh sách/1 kế hoạch đã lưu | features/sca/components/advisor/AdvisorTab.tsx | components/sca/advisor/AdvisorHistorySheet.tsx | ☑ |  |
| A116 | Xoá kế hoạch đã lưu | features/sca/components/advisor/AdvisorTab.tsx | components/sca/advisor/AdvisorHistorySheet.tsx | ☑ | Xoá ngay, không hỏi lại (như web) |

### Tab Library

| ID | Hành động | File web | File mobile | Trạng thái | Ghi chú |
|---|---|---|---|---|---|
| A117 | Upload file (init → signed upload → create) | features/sca/components/LibraryTab.tsx | lib/sca/client/pickLibraryFile.ts | ☑ | Tải ảnh lên đã thử; chọn file tài liệu (PDF/Word) và trên máy thật chưa thử |
| A118 | Thêm link (đọc ngày đăng `pageDate`) | features/sca/components/LibraryTab.tsx | components/sca/library/LibraryAddSheet.tsx | ☑ | Tự điền tiêu đề từ trang; ngày đăng gõ dd/mm/yyyy |
| A119 | Dán từ clipboard | features/sca/components/LibraryTab.tsx | components/sca/library/LibraryAddSheet.tsx | ⚠ | Đã làm nút Dán ảnh (expo-clipboard), chưa thử được |
| A120 | Thêm ghi chú/bài viết | features/sca/components/LibraryTab.tsx | components/sca/library/LibraryAddSheet.tsx | ☑ |  |
| A121 | Sửa item | features/sca/components/LibraryTab.tsx | components/sca/library/LibraryEditSheet.tsx | ☑ | Ngày gõ dd/mm/yyyy thay ô chọn ngày |
| A122 | Tìm | features/sca/components/LibraryTab.tsx | components/sca/panels/LibraryPanel.tsx | ☑ |  |
| A123 | Lọc loại (file, image, link, article, note) | features/sca/components/LibraryTab.tsx | components/sca/panels/LibraryPanel.tsx | ☑ | Số đếm đúng; bấm lọc từng loại chưa thử |
| A124 | Ghim | features/sca/components/LibraryTab.tsx | components/sca/library/LibraryRow.tsx | ☑ |  |
| A125 | AI tóm tắt | features/sca/components/LibraryTab.tsx | components/sca/library/LibraryDetail.tsx | ⚠ | Máy local không có AI: chỉ thử được thông báo lỗi |
| A126 | Dùng làm avatar | features/sca/components/LibraryTab.tsx | components/sca/library/LibraryDetail.tsx | ☑ | Đã ghi vào hồ sơ; ảnh không hiện ở local do link ký trỏ host nội bộ Docker |
| A127 | Mở (signed URL) | features/sca/components/LibraryTab.tsx | components/sca/library/LibraryDetail.tsx | ⚠ | Link ký trả 200; chưa bấm mở trên máy thật |
| A128 | Tải xuống | features/sca/components/LibraryTab.tsx | components/sca/library/LibraryDetail.tsx | ⚠ | Link tải trả 200 kèm attachment; chưa bấm tải trên máy thật |
| A129 | Xoá (confirm) | features/sca/components/LibraryTab.tsx | components/sca/panels/LibraryPanel.tsx | ☑ |  |
| A130 | Tìm người trên web (theo tên/số ĐT) | features/sca/components/LibraryTab.tsx | components/sca/library/LibraryWebSheet.tsx | ⚠ | Máy local không có AI: thử giao diện với kết quả giả lập và thông báo lỗi |
| A131 | Thêm kết quả web | features/sca/components/LibraryTab.tsx | components/sca/library/LibraryWebSheet.tsx | ☑ | Với kết quả giả lập; lưu thật vào Supabase local |
| A132 | Tick item rồi phân tích → AnalysisReviewSheet | features/sca/components/LibraryTab.tsx | components/sca/AnalysisReviewSheet.tsx | ⚠ | Chưa chạy với AI thật |
| A133 | Thêm/sửa/xoá sự kiện đời | features/sca/components/LibraryTab.tsx | components/sca/library/PersonEventsBoard.tsx | ☑ |  |
| A134 | Chấp nhận/từ chối đề xuất life_event | features/sca/components/LibraryTab.tsx | components/sca/panels/LibraryPanel.tsx | ☑ | Sửa lỗi core (web cũng bị): nhận đề xuất khi có từ 2 mốc làm mất mốc đầu |

### Trợ lý AI

| ID | Hành động | File web | File mobile | Trạng thái | Ghi chú |
|---|---|---|---|---|---|
| A135 | Mở nút nổi | features/sca/components/assistant/ScaAssistantHost.tsx | components/FloatingChatBot.tsx | ⚠ | Nút nổi tự chế; không ScaAssistantHost |
| A136 | Gửi tin (POST assistant; 503 → fallback `detectIntent` rule-based) | features/sca/components/assistant/ScaAssistantHost.tsx | components/FloatingChatBot.tsx; lib/chatAi.ts; supabase/functions/ai-chat | ⚠ | Hỏi ai-chat + rule counsel; không POST assistant và 22 write tool |
| A137 | Prompt mẫu | features/sca/components/assistant/ScaAssistantHost.tsx | components/FloatingChatBot.tsx | ⚠ | 3 prompt tự đặt, không prompt mẫu web |
| A138 | Xác nhận ghi (ProposalCard) | features/sca/components/assistant/ScaAssistantHost.tsx | components/FloatingChatBot.tsx; lib/chatAi.ts | ⚠ | Proposal tự chế; không ProposalCard |
| A139 | Từ chối ghi | features/sca/components/assistant/ScaAssistantHost.tsx | components/FloatingChatBot.tsx; lib/chatAi.ts | ⚠ | Proposal tự chế; không ProposalCard |
| A140 | "Thêm vào Smart" (promote) | features/sca/components/assistant/ScaAssistantHost.tsx |  | ☐ | Chưa promote / đổi intent / chạy lại tìm |
| A141 | Đổi intent (search/add/opportunity) | features/sca/components/assistant/ScaAssistantHost.tsx |  | ☐ | Chưa promote / đổi intent / chạy lại tìm |
| A142 | Chạy lại/mở rộng tìm | features/sca/components/assistant/ScaAssistantHost.tsx |  | ☐ | Chưa promote / đổi intent / chạy lại tìm |
| A143 | Lưu chat vào Ghi chú | features/sca/components/assistant/ScaAssistantHost.tsx |  | ☐ | Chưa lưu chat vào Ghi chú / mở Ghi chú |
| A144 | Mở Ghi chú | features/sca/components/assistant/ScaAssistantHost.tsx |  | ☐ | Chưa lưu chat vào Ghi chú / mở Ghi chú |
| A145 | Mở người từ kết quả | features/sca/components/assistant/ScaAssistantHost.tsx |  | ☐ | Chưa mở người từ kết quả trợ lý |

### Tin nhắn

| ID | Hành động | File web | File mobile | Trạng thái | Ghi chú |
|---|---|---|---|---|---|
| A146 | Tải/mở phòng | features/sca/components/messages/ScaMessagesClient.tsx | app/(app)/messages.tsx; lib/api.ts; lib/smartMessages.ts | ⚠ | DM sca_threads theo dossier; không match số ĐT / sca_user_id_by_phone |
| A147 | Bắt đầu DM với Smart contact có tài khoản (match số ĐT) | features/sca/components/messages/ScaMessagesClient.tsx | app/(app)/messages.tsx; lib/api.ts; lib/smartMessages.ts | ⚠ | DM sca_threads theo dossier; không match số ĐT / sca_user_id_by_phone |
| A148 | Mở thread | features/sca/components/messages/ScaMessagesClient.tsx | app/(app)/messages.tsx; lib/api.ts; lib/smartMessages.ts | ⚠ | DM sca_threads theo dossier; không match số ĐT / sca_user_id_by_phone |
| A149 | Gửi tin | features/sca/components/messages/ScaMessagesClient.tsx | app/(app)/messages.tsx; lib/api.ts; lib/smartMessages.ts | ⚠ | DM sca_threads theo dossier; không match số ĐT / sca_user_id_by_phone |
| A150 | Nút "Nhắn tin" từ dossier/meeting (user-by-phone) | features/sca/components/messages/ScaMessagesClient.tsx |  | ☐ | Chưa nút Nhắn tin từ dossier/meeting qua user-by-phone |

### Meeting prep

| ID | Hành động | File web | File mobile | Trạng thái | Ghi chú |
|---|---|---|---|---|---|
| A151 | Đặt lại | features/sca/components/meeting/MeetingPrepPanel.tsx | app/(app)/meetings.tsx | ⚠ | CRUD sca_meetings; không MeetingPrepPanel + lịch CRM |
| A152 | Sửa cuộc gặp | features/sca/components/meeting/MeetingPrepPanel.tsx | app/(app)/meetings.tsx | ⚠ | CRUD sca_meetings; không MeetingPrepPanel + lịch CRM |
| A153 | Xoá | features/sca/components/meeting/MeetingPrepPanel.tsx | app/(app)/meetings.tsx | ⚠ | CRUD sca_meetings; không MeetingPrepPanel + lịch CRM |
| A154 | Chọn người | features/sca/components/meeting/MeetingPrepPanel.tsx | app/(app)/meetings.tsx | ⚠ | CRUD sca_meetings; không MeetingPrepPanel + lịch CRM |
| A155 | Mở dossier | features/sca/components/meeting/MeetingPrepPanel.tsx | app/(app)/meetings.tsx | ⚠ | Mở /person/:id |
| A156 | Nhắn tin | features/sca/components/meeting/MeetingPrepPanel.tsx |  | ☐ | Chưa nhắn tin / gọi từ meeting prep |
| A157 | Gọi | features/sca/components/meeting/MeetingPrepPanel.tsx |  | ☐ | Chưa nhắn tin / gọi từ meeting prep |
| A158 | Tạo AI brief | features/sca/components/meeting/MeetingPrepPanel.tsx | app/(app)/meetings.tsx; lib/chatAi.ts | ⚠ | Brief bằng askChatAi; không POST meeting-brief |
| A159 | Copy brief | features/sca/components/meeting/MeetingPrepPanel.tsx |  | ☐ | Chưa copy brief |

### Settings

| ID | Hành động | File web | File mobile | Trạng thái | Ghi chú |
|---|---|---|---|---|---|
| A160 | Đổi ngôn ngữ SCA (7 ngôn ngữ, dịch thiếu qua i18n) | features/sca/i18n/ScaLanguageSettings.tsx | app/(app)/settings.tsx | ⚠ | Chỉ vi/en. Web: 7 ngôn ngữ + dịch nền qua i18n |

## B — Màn hình / tab / sheet

8 màn (U1–U8) + 8 tab (U9–U16) + 22 sheet (U17–U38).

| ID | Mục | File web | File mobile | Trạng thái | Ghi chú |
|---|---|---|---|---|---|
| U1 | S1 People list | features/sca/components/PeopleList.tsx | app/(app)/smart.tsx; components/sca/PeopleList.tsx | ⚠ | Bố cục điện thoại và tablet theo web; mở được hồ sơ; chưa thêm được người (T6.2–T6.4) |
| U2 | S2 Form người mới | features/sca/components/ManualForm.tsx | app/add.tsx | ⚠ | Form rút gọn |
| U3 | S3 Saved dossier | features/sca/components/SavedDossier.tsx | app/sca/[id].tsx; components/sca/SavedDossier.tsx; components/sca/ScaDossierShell.tsx | ⚠ | Có 2/8 tab (Hồ sơ nhân vật, Tâm lý & hành vi); chưa thử máy thật |
| U4 | S4 Trợ lý AI | features/sca/components/assistant/ScaAssistantHost.tsx | components/FloatingChatBot.tsx; app/chat-ai.tsx | ⚠ | Chat nổi + màn chat-ai, không trợ lý SCA |
| U5 | S5 Danh sách tin nhắn | features/sca/components/messages/ScaMessagesClient.tsx | app/(app)/messages.tsx | ⚠ | List và thread gộp một màn |
| U6 | S6 Thread tin nhắn | features/sca/components/messages/ScaMessageThread.tsx | app/(app)/messages.tsx | ⚠ | Thread trong cùng màn messages |
| U7 | S7 Meeting prep | features/sca/components/meeting/MeetingPrepPanel.tsx | app/(app)/meetings.tsx | ⚠ | Màn cuộc hẹn riêng, không MeetingPrepPanel |
| U8 | S8 Cài đặt ngôn ngữ | features/sca/i18n/ScaLanguageSettings.tsx | app/(app)/settings.tsx | ⚠ | 2 ngôn ngữ |
| U9 | Tab profile | features/sca/components/ProfileTab.tsx | components/sca/ProfileTab.tsx | ⚠ | Chạy trên Expo web 375px và 800px; chưa thử máy thật |
| U10 | Tab personality | features/sca/components/PsychInbox.tsx | components/sca/PsychInbox.tsx | ⚠ | Chạy trên Expo web 375px và 800px; chưa thử máy thật |
| U11 | Tab motive | features/sca/components/MotiveNeedsPyramid.tsx | components/sca/panels/MotivePanel.tsx | ⚠ | Chạy trên Expo web; chưa thử máy thật |
| U12 | Tab relations | features/sca/components/inline/InlinePowerMap.tsx | components/tabs/RelationsPane.tsx; app/power-map.tsx | ⚠ | Không power map 8 slot |
| U13 | Tab history | features/sca/components/HistoryPane.tsx | components/tabs/HistoryPane.tsx | ⚠ | Lưu trong fields[] của dossier; web dùng bảng/API riêng |
| U14 | Tab strategy | features/sca/components/StrategyPlanBoard.tsx | components/tabs/StrategyPane.tsx | ⚠ | JSON trong field strategy |
| U15 | Tab counsel (Quân sư) | features/sca/components/advisor/AdvisorTab.tsx | components/tabs/CounselPane.tsx | ⚠ | Không sca_advisor_plans |
| U16 | Tab library | features/sca/components/LibraryTab.tsx | components/tabs/LibraryPane.tsx | ⚠ | Lưu trong fields[] của dossier; web dùng bảng/API riêng |
| U17 | Sheet Smart Input | features/sca/components/SmartInputCard.tsx | app/smart-input.tsx | ⚠ | Full screen, không sheet |
| U18 | Sheet Quick Add | features/sca/components/ScaQuickAddSheet.tsx |  | ☐ | Chưa có |
| U19 | PersonContextMenu | features/sca/components/PersonContextMenu.tsx | components/sca/PersonContextMenu.tsx | ⚠ | Đủ mục trên Expo web; chưa thử máy thật |
| U20 | ShareContactSheet | features/sca/components/ShareContactSheet.tsx | components/sca/ShareContactSheet.tsx | ⚠ | Chạy trên Expo web; chưa thử máy thật |
| U21 | ContactsTransfer | features/sca/components/ContactsTransfer.tsx | components/sca/ContactsTransfer.tsx | ⚠ | Chạy trên Expo web; chưa thử máy thật |
| U22 | AnalyzeChoiceSheet | features/sca/components/AnalyzeChoiceSheet.tsx | components/sca/AnalyzeChoiceSheet.tsx | ⚠ | 2/3 lựa chọn; chưa thử với AI thật |
| U23 | AnalysisReviewSheet | features/sca/components/AnalysisReviewSheet.tsx |  | ☐ | Chưa có |
| U24 | PortraitPicker | features/sca/components/PortraitPicker.tsx | components/sca/PortraitPicker.tsx | ⚠ | Chạy trên Expo web; chưa thử AI đoán và máy thật |
| U25 | RelationMilestoneSheet | features/sca/components/RelationMilestoneSheet.tsx |  | ☐ | Chưa có |
| U26 | LibraryAddSheet | features/sca/components/LibraryAddSheet.tsx |  | ☐ | Chưa có |
| U27 | LibraryEditSheet | features/sca/components/LibraryEditSheet.tsx |  | ☐ | Chưa có |
| U28 | LibraryWebSheet | features/sca/components/LibraryWebSheet.tsx |  | ☐ | Chưa có |
| U29 | PowerSlotPanel/PowerSlotEditor | features/sca/components/PowerSlotPanel.tsx |  | ☐ | Chưa có |
| U30 | PowerPersonPicker | features/sca/components/PowerPersonPicker.tsx |  | ☐ | Chưa có |
| U31 | PowerAddRelation | features/sca/components/PowerAddRelation.tsx |  | ☐ | Chưa có |
| U32 | PowerMergeSheet | features/sca/components/PowerMergeSheet.tsx |  | ☐ | Chưa có |
| U33 | PowerAiCleanupSheet | features/sca/components/PowerAiCleanupSheet.tsx |  | ☐ | Chưa có |
| U34 | PromoteMention | features/sca/components/PromoteMention.tsx |  | ☐ | Chưa có |
| U35 | PowerSlotHoverCard | features/sca/components/PowerSlotHoverCard.tsx |  | ☐ | Chưa có |
| U36 | AdvisorHistorySheet | features/sca/components/advisor/AdvisorHistorySheet.tsx | components/tabs/CounselPane.tsx | ⚠ | Modal lịch sử trong fields |
| U37 | AdvisorPicker | features/sca/components/advisor/AdvisorPicker.tsx | components/advisor/AdvisorPickerSheet.tsx | ⚠ | Picker tự chế |
| U38 | ScaCalendarEventLauncher | features/smart-contact-ai/components/interactions/ScaCalendarEventLauncher.tsx |  | ☐ | Chưa có |

## C — smart-contact-ai

Nguồn đã đọc: `app/(shell)/smart-contact/**/page.tsx` (14 page), client trong `features/smart-contact-ai/components/`, `app/api/smart-contact-ai/**/route.ts` (66 file route), migration `supabase/migrations/*sca*` và scan cache.
`/smart-contact/messages` dùng lại `ScaMessagesClient` (đã nằm ở A146–A150). `/relationships` chỉ redirect sang relationship-map.

| ID | Hành động | File web | File mobile | Trạng thái | Ghi chú |
|---|---|---|---|---|---|
| C-1 | Redirect /smart-contact → /smart-contact/dashboard | app/(shell)/smart-contact/page.tsx |  | ☐ | Chưa route redirect |
| C-2 | Dashboard: KPI tổng / mới 7 ngày / thiếu SĐT, bấm mở contacts đã lọc | features/smart-contact-ai/components/dashboard/ScaDashboardClient.tsx | app/(app)/dashboard.tsx | ⚠ | KPI đếm dossier stage; thiếu lọc hasPhone/updatedSince của directory |
| C-3 | Dashboard: follow-up, sinh nhật, liên hệ cũ; bấm mở drawer | features/smart-contact-ai/components/dashboard/DashTodaySection.tsx |  | ☐ | Chưa follow-up / birthday / stale |
| C-4 | Dashboard: facet giới tính, công ty, nguồn → contacts | features/smart-contact-ai/components/dashboard/DirectoryBreakdownGrid.tsx |  | ☐ | Chưa facets |
| C-5 | Dashboard: mở review trùng | features/smart-contact-ai/components/directory/DuplicateReviewModal.tsx | components/DuplicateReviewSheet.tsx | ⚠ | Sheet trùng nằm ở Sources, so khớp local, không suggestions API |
| C-6 | Contacts: tìm, sort, facet, chip all/smart | features/smart-contact-ai/components/directory/ScaDirectoryClient.tsx | app/(app)/sources.tsx | ⚠ | Sources lọc dossier stage=source/smart; không sca_directory |
| C-7 | Contacts: list/grid, chọn cột, kéo độ rộng cột | features/smart-contact-ai/components/directory/DirectoryHeader.tsx |  | ☐ | Chưa bảng cột directory |
| C-8 | Contacts: thêm tay, drawer chi tiết, sửa inline | features/smart-contact-ai/components/directory/ContactDetailDrawer.tsx | app/add.tsx; app/source-contact/[id].tsx | ⚠ | Form/card dossier, không drawer directory |
| C-9 | Contacts: gắn sao | features/smart-contact-ai/components/directory/ScaDirectoryClient.tsx | lib/api.ts | ⚠ | Sao trên dossier, không overlay directory |
| C-10 | Contacts: promote lên Smart (evaluatePromoteRow, ≤50) | features/smart-contact-ai/lib/promoteToSmart.ts | components/ConvertToSmartSheet.tsx | ⚠ | Đổi stage trên sca_dossiers; web dùng sca_smart_profiles + promote/demote API |
| C-11 | Contacts: chọn nhiều rồi xoá; xoá theo nguồn | features/smart-contact-ai/hooks/useScaDirectoryBulkActions.ts | app/(app)/sources.tsx | ⚠ | Chọn nhiều chỉ để promote; chưa bulk-delete |
| C-12 | Contacts: import Excel/VCF và Google từ directory | features/smart-contact-ai/components/directory/DirectoryImportModals.tsx | app/source-import.tsx; app/source-google.tsx | ⚠ | Import CSV/Google tự chế; không batch preview/commit web |
| C-13 | Contacts: export xlsx/csv/vcf/pdf/png | features/smart-contact-ai/lib/exportDirectory.ts |  | ☐ | Chưa export directory |
| C-14 | Contacts: quét trùng, gộp / bỏ qua / resolve | features/smart-contact-ai/hooks/useScaDuplicates.ts | components/DuplicateReviewSheet.tsx; lib/duplicates.ts | ⚠ | So khớp local; không duplicates merge/ignore/resolve |
| C-15 | Contacts: nhóm — tạo, sửa, xoá, thêm thành viên, nhóm từ AI | features/smart-contact-ai/hooks/useScaGroups.ts |  | ☐ | Chưa groups |
| C-16 | Contacts: ghi chú, quan hệ, lịch sử tương tác trên drawer | features/smart-contact-ai/components/directory/ContactHistoryModal.tsx |  | ☐ | Chưa contact notes / interactions trên directory |
| C-17 | Contacts: ảnh đại diện | app/api/smart-contact-ai/contacts/[source]/[ref]/avatar/route.ts |  | ☐ | Chưa avatar directory |
| C-18 | Contacts: chia sẻ contact directory | app/api/smart-contact-ai/contacts/[source]/[ref]/share/route.ts |  | ☐ | Chưa share directory |
| C-19 | Contacts: overlay + tags cá nhân | app/api/smart-contact-ai/contacts/[source]/[ref]/overlay/route.ts |  | ☐ | Chưa overlay/tags |
| C-20 | Chat: danh sách session, đổi tên, xoá | features/smart-contact-ai/components/chat/ScaChatClient.tsx | app/chat-ai.tsx | ⚠ | Chat một lượt; không sca_chat_sessions |
| C-21 | Chat: gửi tin, đính kèm, ProposalCard | features/smart-contact-ai/components/chat/ProposalCard.tsx | components/FloatingChatBot.tsx | ⚠ | Proposal tự chế, không agent chat web |
| C-22 | Scan danh thiếp: chụp/chọn ảnh, confirm, mở contact | features/smart-contact-ai/components/scan-card/ScanCardClient.tsx | app/source-scan.tsx | ⚠ | Scan tự chế, không scan/card + confirm |
| C-23 | Scan tài liệu: tab scan và tab của tôi, confirm lưu | features/smart-contact-ai/components/scan-document/ScanDocumentClient.tsx |  | ☐ | Chưa scan-document |
| C-24 | Storage: dung lượng, danh sách file, xoá, mở | features/smart-contact-ai/components/storage/StorageClient.tsx |  | ☐ | Chưa màn storage |
| C-25 | Integrations: nối / đồng bộ / ngắt Google nhiều tài khoản | features/smart-contact-ai/components/integrations/IntegrationsClient.tsx | app/source-google.tsx; app/source-integrations.tsx | ⚠ | Google tự chế; không OAuth start/callback/sync web |
| C-26 | Integrations: preview file, commit, lịch sử batch | features/smart-contact-ai/components/integrations/ImportHistoryList.tsx | app/source-import.tsx | ⚠ | Không import preview/commit/batch |
| C-27 | Interactions: lịch + MeetingPrepPanel, chọn người, sửa/xoá event | features/smart-contact-ai/components/interactions/InteractionsClient.tsx | app/(app)/meetings.tsx | ⚠ | sca_meetings; không lịch CRM và MeetingPrepPanel |
| C-28 | Notes: tạo, sửa, xoá | features/smart-contact-ai/components/notes/ScaNotesClient.tsx | app/source-notes.tsx | ⚠ | Ghi chú title/body; không content/sync/convert web |
| C-29 | Notes: extract AI và convert thành contact | features/smart-contact-ai/components/notes/NoteConvertModal.tsx |  | ☐ | Chưa extract/convert |
| C-30 | Relationship map: graph hoặc list, phân tích mạng, follow-up | features/smart-contact-ai/components/relationship-map/SmartNetworkMap.tsx | app/power-map.tsx | ⚠ | SVG quanh 1 dossier; không graph quan hệ directory |
| C-31 | Relationship map: power map 1 người (InlinePowerMap) | features/smart-contact-ai/components/relationship-map/PersonPowerMapView.tsx | app/power-map.tsx | ⚠ | Không InlinePowerMap 8 slot |
| C-32 | Relationship map: CRUD quan hệ, layout, list, path, tier draft, relation-check | features/smart-contact-ai/components/relationships/RelationshipsClient.tsx |  | ☐ | Chưa relations API |
| C-33 | Redirect /relationships → /relationship-map?tab=relations | app/(shell)/smart-contact/relationships/page.tsx |  | ☐ | Chưa redirect |
| C-34 | Settings: ScaLanguageSettings 7 ngôn ngữ | features/smart-contact-ai/components/settings/SettingsClient.tsx | app/(app)/settings.tsx | ⚠ | Chỉ vi/en; không dịch nền |
| C-35 | Messages: ScaMessagesClient nhúng trong smart-contact | app/(shell)/smart-contact/messages/page.tsx | app/(app)/messages.tsx | ⚠ | Cùng lệch với A146–A150 |
| C-36 | API GET dashboard | app/api/smart-contact-ai/dashboard/route.ts | `routes/sai.ts` | ☑ | `GET /sai/dashboard` |
| C-37 | API GET directory | app/api/smart-contact-ai/directory/route.ts | `routes/sai.ts` | ☑ | `GET /sai/directory` cùng query web |
| C-38 | API GET directory/facets | app/api/smart-contact-ai/directory/facets/route.ts |  | ☐ | Chưa handler trên sca-api |
| C-39 | API POST directory/export | app/api/smart-contact-ai/directory/export/route.ts |  | ☐ | Chưa handler trên sca-api |
| C-40 | API POST contacts | app/api/smart-contact-ai/contacts/route.ts | `routes/sai.ts` | ☑ | `POST /sai/contacts` |
| C-41 | API GET/PATCH/DELETE contacts/[source]/[ref] | app/api/smart-contact-ai/contacts/[source]/[ref]/route.ts | `routes/sai.ts` | ☑ | ` /sai/contacts/:source/:ref` |
| C-42 | API POST contacts/[source]/[ref]/avatar | app/api/smart-contact-ai/contacts/[source]/[ref]/avatar/route.ts |  | ☐ | Chưa handler trên sca-api |
| C-43 | API GET/POST contacts/[source]/[ref]/notes | app/api/smart-contact-ai/contacts/[source]/[ref]/notes/route.ts |  | ☐ | Chưa handler trên sca-api |
| C-44 | API PATCH/DELETE contacts/[source]/[ref]/notes/[id] | app/api/smart-contact-ai/contacts/[source]/[ref]/notes/[id]/route.ts |  | ☐ | Chưa handler trên sca-api |
| C-45 | API PUT contacts/[source]/[ref]/overlay | app/api/smart-contact-ai/contacts/[source]/[ref]/overlay/route.ts |  | ☐ | Chưa handler trên sca-api |
| C-46 | API POST contacts/[source]/[ref]/share | app/api/smart-contact-ai/contacts/[source]/[ref]/share/route.ts |  | ☐ | Chưa handler trên sca-api |
| C-47 | API POST contacts/bulk-delete | app/api/smart-contact-ai/contacts/bulk-delete/route.ts |  | ☐ | Chưa handler trên sca-api |
| C-48 | API POST contacts/delete-by-source | app/api/smart-contact-ai/contacts/delete-by-source/route.ts |  | ☐ | Chưa handler trên sca-api |
| C-49 | API GET duplicates | app/api/smart-contact-ai/duplicates/route.ts | `routes/sai.ts` | ☑ | `GET /sai/duplicates`, `scan=1` gọi `sca_find_duplicates` |
| C-50 | API POST duplicates/merge | app/api/smart-contact-ai/duplicates/merge/route.ts |  | ☐ | Chưa handler trên sca-api |
| C-51 | API POST duplicates/ignore | app/api/smart-contact-ai/duplicates/ignore/route.ts | `routes/sai.ts` | ☑ | `POST /sai/duplicates/ignore` |
| C-52 | API POST duplicates/resolve | app/api/smart-contact-ai/duplicates/resolve/route.ts |  | ☐ | Chưa handler trên sca-api |
| C-53 | API GET/POST groups | app/api/smart-contact-ai/groups/route.ts | `routes/sai.ts` | ☑ | `GET/POST /sai/groups` |
| C-54 | API PATCH/DELETE groups/[id] | app/api/smart-contact-ai/groups/[id]/route.ts | `routes/sai.ts` | ☑ | `/sai/groups/:id` |
| C-55 | API POST groups/[id]/members | app/api/smart-contact-ai/groups/[id]/members/route.ts | `routes/sai.ts` | ☑ | `/sai/groups/:id/members` |
| C-56 | API POST groups/from-ai | app/api/smart-contact-ai/groups/from-ai/route.ts |  | ☐ | Chưa handler trên sca-api |
| C-57 | API GET/POST tags | app/api/smart-contact-ai/tags/route.ts |  | ☐ | Chưa handler trên sca-api |
| C-58 | API GET/POST/PATCH/DELETE relations | app/api/smart-contact-ai/relations/route.ts | `routes/sai.ts` | ⚠ | Mới `GET /sai/relations`. Chưa ghi quan hệ |
| C-59 | API GET/PUT/DELETE relations/layout | app/api/smart-contact-ai/relations/layout/route.ts |  | ☐ | Chưa handler trên sca-api |
| C-60 | API GET/POST/PATCH/DELETE relations/lists | app/api/smart-contact-ai/relations/lists/route.ts |  | ☐ | Chưa handler trên sca-api |
| C-61 | API GET/POST/PATCH/DELETE relations/tier-drafts | app/api/smart-contact-ai/relations/tier-drafts/route.ts |  | ☐ | Chưa handler trên sca-api |
| C-62 | API POST relations/path | app/api/smart-contact-ai/relations/path/route.ts |  | ☐ | Chưa handler trên sca-api |
| C-63 | API POST relation-check | app/api/smart-contact-ai/relation-check/route.ts |  | ☐ | Chưa handler trên sca-api |
| C-64 | API POST relation-check/confirm | app/api/smart-contact-ai/relation-check/confirm/route.ts |  | ☐ | Chưa handler trên sca-api |
| C-65 | API GET/POST network-analysis | app/api/smart-contact-ai/network-analysis/route.ts |  | ☐ | Chưa handler trên sca-api |
| C-66 | API GET smart-people | app/api/smart-contact-ai/smart-people/route.ts | `routes/sai.ts` | ☑ | `GET /sai/smart-people` |
| C-67 | API GET/POST interactions | app/api/smart-contact-ai/interactions/route.ts | `routes/sai.ts` | ☑ | `/sai/interactions` |
| C-68 | API DELETE interactions/[id] | app/api/smart-contact-ai/interactions/[id]/route.ts |  | ☐ | Chưa handler trên sca-api |
| C-69 | API GET/POST/PATCH follow-ups | app/api/smart-contact-ai/follow-ups/route.ts | `routes/sai.ts` | ☑ | `/sai/follow-ups` |
| C-70 | API GET/POST notes | app/api/smart-contact-ai/notes/route.ts | `routes/sai.ts` | ⚠ | `/sai/notes` trên `sca_notes`. Chưa `ai_draft` |
| C-71 | API GET/PATCH/DELETE notes/[id] | app/api/smart-contact-ai/notes/[id]/route.ts | `routes/sai.ts` | ⚠ | Có PATCH/DELETE `/sai/notes/:id`. Chưa GET một ghi chú |
| C-72 | API POST notes/[id]/extract | app/api/smart-contact-ai/notes/[id]/extract/route.ts |  | ☐ | Chưa handler trên sca-api |
| C-73 | API POST notes/[id]/convert | app/api/smart-contact-ai/notes/[id]/convert/route.ts |  | ☐ | Chưa handler trên sca-api |
| C-74 | API POST chat | app/api/smart-contact-ai/chat/route.ts |  | ☐ | Chưa handler trên sca-api |
| C-75 | API GET/POST chat/sessions | app/api/smart-contact-ai/chat/sessions/route.ts |  | ☐ | Chưa handler trên sca-api |
| C-76 | API GET/PATCH/DELETE chat/sessions/[id] | app/api/smart-contact-ai/chat/sessions/[id]/route.ts |  | ☐ | Chưa handler trên sca-api |
| C-77 | API POST agent/execute | app/api/smart-contact-ai/agent/execute/route.ts |  | ☐ | Chưa handler trên sca-api |
| C-78 | API POST scan/card | app/api/smart-contact-ai/scan/card/route.ts |  | ☐ | Chưa handler trên sca-api |
| C-79 | API POST scan/card/confirm | app/api/smart-contact-ai/scan/card/confirm/route.ts |  | ☐ | Chưa handler trên sca-api |
| C-80 | API POST scan/document | app/api/smart-contact-ai/scan/document/route.ts |  | ☐ | Chưa handler trên sca-api |
| C-81 | API POST scan/document/confirm | app/api/smart-contact-ai/scan/document/confirm/route.ts |  | ☐ | Chưa handler trên sca-api |
| C-82 | API GET scan/document/mine | app/api/smart-contact-ai/scan/document/mine/route.ts |  | ☐ | Chưa handler trên sca-api |
| C-83 | API GET integrations | app/api/smart-contact-ai/integrations/route.ts | `routes/sai.ts` | ☑ | `GET /sai/integrations` không trả ciphertext |
| C-84 | API GET integrations/google/start | app/api/smart-contact-ai/integrations/google/start/route.ts | `server/googleSync.ts` | ⚠ | `GET /sai/integrations/google/start` trả `{authUrl}`. Cần query `origin` |
| C-85 | API GET integrations/google/callback | app/api/smart-contact-ai/integrations/google/callback/route.ts | `server/googleSync.ts` | ⚠ | `POST /sai/integrations/google/callback` `{code, origin}` + Bearer. Web là GET HTML vì cookie trình duyệt; edge không giữ cookie đó |
| C-86 | API POST integrations/google/sync | app/api/smart-contact-ai/integrations/google/sync/route.ts | `server/googleSync.ts` | ☑ | People API trên edge, trang 40. Token chỉ ciphertext |
| C-87 | API DELETE integrations/google | app/api/smart-contact-ai/integrations/google/route.ts | `routes/sai.ts` | ☑ | `DELETE /sai/integrations/google` |
| C-88 | API GET/POST integrations/import | app/api/smart-contact-ai/integrations/import/route.ts | `server/directImport.ts` | ⚠ | `POST /sai/integrations/import` ghi thẳng, đợt 40, tối đa 1000. Không worker nền |
| C-89 | API POST integrations/import/preview | app/api/smart-contact-ai/integrations/import/preview/route.ts |  | ☐ | Chưa handler trên sca-api |
| C-90 | API POST integrations/import/commit | app/api/smart-contact-ai/integrations/import/commit/route.ts |  | ☐ | Chưa handler trên sca-api |
| C-91 | API GET storage/summary | app/api/smart-contact-ai/storage/summary/route.ts |  | ☐ | Chưa handler trên sca-api |
| C-92 | API GET storage/files | app/api/smart-contact-ai/storage/files/route.ts |  | ☐ | Chưa handler trên sca-api |
| C-93 | API DELETE storage/files/[id] | app/api/smart-contact-ai/storage/files/[id]/route.ts |  | ☐ | Chưa handler trên sca-api |
| C-94 | API GET files/[id]/url | app/api/smart-contact-ai/files/[id]/url/route.ts |  | ☐ | Chưa handler trên sca-api |
| C-95 | API GET files/[id]/raw | app/api/smart-contact-ai/files/[id]/raw/route.ts |  | ☐ | Chưa handler trên sca-api |
| C-96 | API DELETE files/[id] | app/api/smart-contact-ai/files/[id]/route.ts |  | ☐ | Chưa handler trên sca-api |
| C-97 | API GET/PATCH settings | app/api/smart-contact-ai/settings/route.ts | `server/settingsRepo.ts` | ⚠ | `/sai/settings`. Nhắc việc theo `reminders_enabled`. Khóa `user_id` |
| C-98 | API GET settings/usage | app/api/smart-contact-ai/settings/usage/route.ts |  | ☐ | Chưa handler trên sca-api |
| C-99 | API GET settings/export | app/api/smart-contact-ai/settings/export/route.ts |  | ☐ | Chưa handler trên sca-api |
| C-100 | API POST settings/purge | app/api/smart-contact-ai/settings/purge/route.ts |  | ☐ | Chưa handler trên sca-api |
| C-101 | API GET status | app/api/smart-contact-ai/status/route.ts |  | ☐ | Chưa handler trên sca-api |
| C-102 | Schema view sca_directory | supabase/migrations/20260816220000_sca_contacts_visibility_files.sql |  | ☐ | MOB không có view; danh bạ là sca_dossiers.stage |
| C-103 | Schema sca_duplicate_suggestions | supabase/migrations/20260816220100_sca_normalize_and_duplicates.sql | lib/duplicates.ts | ⚠ | Chưa có bảng; trùng tính trên client |
| C-104 | Schema dismiss cặp trùng | supabase/migrations/20260824174400_sca_duplicates_dismiss_stale.sql |  | ☐ | Chưa dismiss |
| C-105 | Schema sca_chat_sessions + sca_chat_messages | supabase/migrations/20260816220300_sca_chat_sessions.sql |  | ☐ | Chat AI web. MOB dùng sca_threads/sca_messages cho DM |
| C-106 | Schema sca_interactions | supabase/migrations/20260817010000_sca_interactions_follow_ups.sql |  | ☐ | Chưa bảng; MOB có sca_meetings khác schema |
| C-107 | Schema sca_follow_ups | supabase/migrations/20260817010000_sca_interactions_follow_ups.sql |  | ☐ | Chưa bảng |
| C-108 | Schema sca_integrations | supabase/migrations/20260817010100_sca_integrations.sql |  | ☐ | Chưa bảng |
| C-109 | Schema sca_import_batches | supabase/migrations/20260817010100_sca_integrations.sql |  | ☐ | Chưa bảng |
| C-110 | Schema sca_contact_groups + members | supabase/migrations/20260819161200_sca_contact_directory_fields.sql |  | ☐ | Chưa bảng |
| C-111 | Schema sca_relations, layout, lists, tier drafts | supabase/migrations/20260816220200_sca_relations_graph.sql |  | ☐ | Quan hệ nằm trong fields dossier |
| C-112 | Schema sca_contact_files | supabase/migrations/20260816220000_sca_contacts_visibility_files.sql |  | ☐ | File library ghi URI vào fields |
| C-113 | Schema sca_notes | supabase/migrations/20261421140000_sca_notes.sql | supabase/migrations/20261203120000_sca_source_hub.sql | ⚠ | MOB: title/body. Web: content, sync_status, ai_draft, convert |
| C-114 | Schema sca_user_settings | supabase/migrations/20260817010200_sca_user_settings.sql | supabase/migrations/20261203090000_sca_module_tables.sql | ⚠ | Có language + reminders. Thiếu birthday_reminders, default_view; ngôn ngữ chưa 7 mã |
| C-115 | Schema Google accounts | supabase/migrations/20260819085102_sca_google_multi_account.sql | supabase/migrations/20261203120000_sca_source_hub.sql | ⚠ | sca_google_accounts lưu token thô; không cùng cơ chế web |
| C-116 | Schema RPC directory facets / dashboard / match contacts | supabase/migrations/20260817010400_sca_dashboard_rpcs.sql |  | ☐ | Dashboard MOB đếm bảng dossier |
| C-117 | Schema network_card_scan_cache + logs | supabase/migrations/20260708210000_network_card_scan_cache.sql |  | ☐ | Chưa bảng scan cache |


## T4 — Tầng data trên app

| ID | Mục | File mobile | Trạng thái | Ghi chú |
|---|---|---|---|---|
| P6.1 | 18 hook web (giữ query key, optimistic) | `hooks/sca/*` | ☑ | Chép nguyên, `fetch` → `scaRequest` (nhận URL web). Bản RN: `useMdUp`, `useContainerWidth` (onLayout), `useRowContextMenu` (long-press), `useMentionSplit` (AsyncStorage) |
| P6.2 | `useFitTextarea` | — | ⚠ | Không chép: `TextInput multiline` của RN tự cao theo chữ |
| P6.3 | `useContactMeetings` | `hooks/sca/useContactMeetings.ts` | ⚠ | Đọc bảng `sca_meetings` của app thay lịch CRM |
| P6.4 | 6 client lib | `lib/sca/client/*` | ☑ | `File` DOM thay bằng `ScaPickedFile` |
| P6.5 | Đọc ảnh/PDF trong Smart Input | `lib/sca/client/readSmartInputFile.ts` | ⚠ | Gọi `sai/scan/card` và `sai/scan/document`; hai route này chưa port ở sca-api |
| P6.6 | T4.4 xoá `lib/api.ts`, `lib/sourceHub.ts` | — | ☐ | Màn cũ còn dùng; xoá khi Phase 6 thay xong màn |
