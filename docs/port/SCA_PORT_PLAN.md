# SCA_PORT_PLAN — Port đầy đủ module SCA từ web CRM sang app sca-mobile

> **Dành cho Cursor (agent).** Đọc hết file này trước khi làm. Làm đúng thứ tự Phase. Mỗi Task xong phải: chạy `npm test` + `npx tsc --noEmit` pass, tick các mục tương ứng trong `docs/port/sca-parity.md`, commit riêng với message `port(sca): <task id> <mô tả>`.

## 0. Ký hiệu & bối cảnh

- `WEB` = `E:\Thinhnguyen\real-estate-crm` (Next.js 15, nguồn chuẩn — CHỈ ĐỌC, không sửa).
- `SCA` = `WEB\features\sca` (module gốc).
- `SCAI` = `WEB\features\smart-contact-ai` (module đi kèm: Sources, dashboard, scan, notes…).
- `API` = `WEB\app\api\sca` (32 file route, 43 handler).
- `MOB` = `E:\Thinhnguyen\sca-mobile` (Expo SDK 58, RN 0.88, expo-router, React Query 5, supabase-js — nơi làm việc).

**Quyết định đã chốt (không được đổi):**
1. App **độc lập**, dùng **Supabase riêng** của MOB. KHÔNG gọi API của CRM, KHÔNG import file từ WEB lúc runtime — **chép file** sang MOB.
2. Port **cả** module `/sca` **và** các trang smart-contact-ai đi kèm (dashboard, Sources/danh bạ, scan thẻ/tài liệu, ghi chú, interactions/meetings, integrations, settings).
3. **UI theo web**: tông xanh dương/slate, font Inter + Be Vietnam Pro, cùng icon, cùng bố cục, cùng chữ.

**Vì sao bản trước thiếu (đừng lặp lại):**
- Viết lại theo ý hiểu thay vì chép → data model rút gọn (1 bảng `sca_dossiers` + cột `stage` + nhét counsel/strategy/library/relations vào mảng `fields`), logic tự chế lệch với web.
- Không có tầng API tương đương 43 handler của web.
- Không có checklist → không ai biết thiếu gì (web có 160 hành động, MOB làm được ~46).

## 1. Luật làm việc cho Cursor (BẮT BUỘC)

1. **Chép trước, sửa sau.** Với mỗi file web có tương đương: mở file web, chép nguyên logic/thứ tự/tên hàm/tên biến/chuỗi hiển thị, chỉ đổi phần DOM → React Native. Không "đơn giản hoá", không gộp tab, không bỏ trạng thái loading/empty/error.
2. **Không bịa tính năng, không bỏ tính năng.** Mọi nút, sheet, confirm, toast, giới hạn số lượng ở web phải có ở MOB. Nếu không làm được trên mobile → ghi vào cột "Ghi chú" trong parity kèm lý do, KHÔNG lặng lẽ bỏ.
3. **Không dùng mock / dữ liệu giả / "Sắp có" / TODO** trong code giao nộp. Nút nào chưa có backend thì chưa được hiển thị.
4. **Giữ nguyên contract API**: đường dẫn, method, body, response JSON, mã lỗi giống `API\**\route.ts`. Copy luôn zod schema.
5. **Giữ nguyên React Query key** như web (`["sca","dossiers"]`, `["sca","analysis",id]`, `["sca","library",id]`…).
6. **Chuỗi hiển thị** lấy từ `WEB\locales\sections\scaModule.ts` + i18n của SCA, không tự đặt câu chữ.
7. Mỗi Task: đọc file web nguồn liệt kê trong Task **trước khi** viết code. Nếu thấy file web liên quan chưa được liệt kê, đọc thêm và bổ sung vào parity.
8. Không xoá dữ liệu Supabase production. Migration chạy trên Supabase branch / local trước.
9. Không commit secrets (`.env`, key). Không đụng `android/` build output, APK.

## 2. Mapping API web → thay thế trên mobile

| Web | Mobile |
|---|---|
| `<dialog>` / `ScaSheet` | bottom sheet (`@gorhom/bottom-sheet` hoặc Modal có snap) — width 480/760 trên tablet |
| `window.confirm` | `Alert.alert` (2 nút, nút nguy hiểm style `destructive`) |
| `navigator.clipboard` | `expo-clipboard` |
| `tel:`, `https://zalo.me/<digits>`, `mailto:` | `Linking.openURL` |
| `localStorage` (`sca-nav-hidden`, `sca-mention-split-v4`, ngôn ngữ) | `@react-native-async-storage/async-storage` cùng key |
| `gsap` (tab Quân sư) | `react-native-reanimated` |
| SVG canvas power map + pointer events | `react-native-svg` + `react-native-gesture-handler` (pan/pinch/drag) |
| `SpeechMicOverlay`, `useLiveDictation` | `expo-speech-recognition` (hoặc `@react-native-voice/voice`) |
| hover card | long-press / tap mở sheet |
| right-click context menu | long-press → action sheet |
| `next/navigation` `router.push(scaPersonHref(id))` | `expo-router` `router.push('/person/'+id)`; giữ `?new=1`, `?id=` semantics bằng route params |
| file input | `expo-document-picker`, `expo-image-picker` |
| `/api/sca/photo` 302 | dùng signed URL trực tiếp từ storage |

---

## PHASE 0 — Kiểm kê & checklist

### T0.1 Tạo `docs/port/sca-parity.md`
- Copy **Phụ lục A** (160 hành động) + **Phụ lục B** (màn hình/tab/sheet) vào file, dạng bảng: `ID | Hành động | File web | File mobile | Trạng thái (☐/☑/⚠) | Ghi chú`.
- Done khi: file có đủ 160 dòng + 8 màn + 8 tab + 22 sheet.

### T0.2 Kiểm kê smart-contact-ai (chưa có trong phụ lục)
- Đọc: `WEB\app\(shell)\smart-contact\**\page.tsx`, `SCAI\components\**`, `SCAI\hooks\**`, `WEB\app\api\smart-contact-ai\**\route.ts`, migration `WEB\supabase\migrations\*smart_contact*`/`*sca*` liên quan bảng contacts, relation, groups, interactions, follow_ups, integrations, chat_sessions, import_batches, duplicate_dismissals, `sca_directory` view, `sca_duplicate_suggestions`.
- Trang cần kiểm kê: dashboard, contacts (Sources), chat, scan-card, scan-document, storage, integrations, interactions (có nhúng `MeetingPrepPanel`), notes, relationship-map (nhúng `InlinePowerMap`), settings (nhúng `ScaLanguageSettings`).
- Viết thêm vào parity phần "Phụ lục C — smart-contact-ai" cùng format (ID bắt đầu `C-`).
- Done khi: mọi page/route/handler SCAI liên quan đều có dòng trong parity.

### T0.3 Đối chiếu hiện trạng MOB
- Với mỗi dòng parity, đánh dấu: ☑ nếu MOB đã làm **đúng như web**, ⚠ nếu làm khác/thiếu (ghi lệch gì), ☐ nếu chưa có.
- Done khi: không còn dòng nào trống trạng thái.

---

## PHASE 1 — Chép logic thuần (core)

### T1.1 Chép core
- Chép nguyên thư mục: `SCA\core\**` (57 file + 50 test, gồm `agent\*`) → `MOB\lib\sca\core\`.
- Chép: `SCA\types.ts`, `SCA\constants.ts`, `SCA\fieldInput.ts`, `SCA\fieldSuggestions.ts`, `SCA\fieldSuggestionsEn.ts`, `SCA\assistantBridge.ts`, `SCA\i18n\core.ts`, `SCA\i18n\scaText.ts` → `MOB\lib\sca\`.
- Chép `WEB\locales\sections\scaModule.ts` → `MOB\lib\sca\i18n\scaModule.ts`.
- Sửa import alias (`@/features/sca/...` → `@/lib/sca/...`), thêm alias vào `tsconfig.json` nếu cần. File nào import DOM/Next → tách phần đó ra hoặc ghi chú.
- Đưa test vào `npm test` (cấu hình runner hiện có của MOB).
- Done khi: `npx tsc --noEmit` pass, 50 test core web pass trên MOB.

### T1.2 Thay code tự chế bằng core web
- Tìm mọi chỗ dùng rồi chuyển sang `lib/sca/core/*`, sau đó **xoá**: `lib/person.ts`, `lib/powerMap.ts`, `lib/strategyPlan.ts`, `lib/motiveNeeds.ts`, `lib/motive.ts`, `lib/portrait.ts`, `lib/advisors.ts`, `lib/advisorAnalyze.ts`, `lib/counselHistory.ts`, `lib/smartMessages.ts`, `lib/duplicates.ts`, `lib/promoteCheck.ts`, `lib/mergeFields.ts`, `lib/demo.ts`, `lib/demoSeed.ts`, và test tương ứng.
- `lib/strings.ts` → thay bằng i18n ở T5.4 (giữ tạm tới đó).
- Done khi: không còn import tới các file đã xoá; test pass.

---

## PHASE 2 — Schema Supabase riêng (bản sao schema web)

### T2.1 Migration bảng SCA
- Đọc tất cả `WEB\supabase\migrations\*sca*.sql` theo thứ tự thời gian. Tạo migration mới trong `MOB\supabase\migrations\` tái tạo:
  - `sca_dossiers` (đủ cột web: `owner_id`, `source_key` unique (owner_id, source_key), `fields jsonb`, `ai_analysis`, `is_favorite`, `pinned_at`, `archived_at`, timestamps…).
  - `sca_smart_profiles` (status: `source` | `smart_active`, `dossier_id`, `data_status`: unprocessed/valid/needs_data/suspected_dup/merged/discarded).
  - `sca_contact_quality_checks`, `sca_contact_merge_history`.
  - `sca_advisor_plans` (không cho authenticated UPDATE — giữ policy như web).
  - `sca_network_notes`, `sca_library_items`, `sca_ui_translations` (đọc: mọi user đăng nhập; ghi: service role).
  - Cột `language` trong `sca_user_settings`.
  - RPC: `sca_user_id_by_phone`, `sca_user_ids_by_phones`, `sca_directory_quick_search`.
  - Storage bucket `sca-files` (jpeg, png, webp, gif, bmp, pdf, doc, docx, xls, xlsx, txt; 50MB), path `${owner}/library/${dossier}/${uuid}.${ext}`, policy owner-only.
  - RLS owner-only (`owner_id = auth.uid()`) cho mọi bảng như web.
- **Bỏ**: `sca_owner_copies`, `sca_sync_peers`, `superadmin_copy_sca_owner`, `check_profile_access` (thay bằng kiểm `profiles.blocked` nếu MOB có).

### T2.2 Migration bảng thay cho phần CRM / smart-contact-ai
- Theo kết quả T0.2, tạo bảng riêng tương đương cho: danh bạ Sources (thay view `sca_directory` + contacts SCAI), duplicate suggestions/dismissals, interactions, follow-ups, groups + members, relations, notes, import batches, integrations, chat (rooms + messages cho DM giữa user app).
- Giữ bảng MOB đang có ích: `profiles`, `ai_providers`, `ai_usage`, `app_settings`, `sca_meetings`, `sca_google_accounts` (thêm mã hoá token — dùng cùng cơ chế mã hoá như `ai_providers`).

### T2.3 Chuyển dữ liệu cũ
- Migration data: `sca_dossiers.stage='source'` → bảng Sources; `stage='smart'` → `sca_dossiers` (schema mới) + `sca_smart_profiles(status='smart_active')`.
- Tách field gộp ra bảng riêng: `counsel_*` → `sca_advisor_plans`; `library_doc` → `sca_library_items` (file local path không chuyển được → bỏ, ghi log); `source_relation` → relations; `interaction`/`upcoming` → giữ trong fields theo format web (`Ngày: dd/mm/yyyy\nLoại: <kind>\n<title>\n<body>`).
- Drop cột `stage`, các bảng `sca_threads`/`sca_messages` cũ sau khi đã có chat mới.
- Done khi: chạy trên Supabase local/branch, đếm số bản ghi trước/sau khớp, app mở được dữ liệu cũ.

---

## PHASE 3 — Backend API: edge function `sca-api`

### T3.1 Khung
- `MOB\supabase\functions\sca-api\index.ts` dùng **Hono** (`npm:hono`), basePath `/sca-api`.
- Middleware auth: đọc `Authorization: Bearer <jwt>`, tạo supabase client theo user; không có user → 401 `SCA_UNAUTH_JSON` y như `SCA\server\requireUser.ts`; lỗi → `{error}` tiếng Việt như `scaJsonError`.
- Core dùng chung: script `npm run sync:core` chép `lib/sca/core` + `types.ts` + `constants.ts` → `supabase/functions/_shared/sca/` và thêm đuôi `.ts` cho import (Deno). Không sửa tay file trong `_shared/sca`.
- Lớp AI `supabase/functions/_shared/ai.ts`: cài lại `runStage`, `dispatchChat`, `dispatchToolChat`, `dispatchVisionExtract`, `requireSmartContactChatStage` (xem `SCA\server\chatStage.ts` + registry trong SCAI) nhưng đọc provider/key từ bảng `ai_providers` và ghi `ai_usage` (tái dùng code trong `supabase/functions/ai-chat`, `ai-extract`). Không cấu hình AI → 503; model lỗi → 502 như web.

### T3.2 Port route — đúng path/method/body/response như `API`
Với mỗi dòng: đọc `API\<path>\route.ts` + service tương ứng trong `SCA\server\`, port sang `sca-api/routes/<path>.ts`.

| Route | Method | Service web cần port |
|---|---|---|
| `dossiers` | GET, POST, PATCH | `dossierRepo.ts` |
| `dossiers/analyze` | GET, POST, PUT | `analyzeDossier.ts` |
| `dossiers/proposals` | POST | `dossierRepo.ts` |
| `dossiers/delete` | POST | `deleteDossiers.ts` |
| `dossiers/demote` | POST | `demoteToSource.ts` |
| `dossiers/promote` | POST | `promoteFromDirectory.ts` |
| `dossiers/favorite`, `dossiers/pin` | POST | `dossierRepo.ts` |
| `dossiers/import` | POST | `importContacts.ts` (≤1000, batch 40) |
| `extract` | POST | `extractDraft.ts` |
| `assistant` | POST | `agent/runAgent.ts`, `agent/readTools.ts` + 22 write tool (`core/agent/toolDefs.ts`, `agentLoop.ts`, `proposalPreview.ts`) |
| `search` | POST | `searchSources.ts` |
| `opportunity` | POST | `findOpportunity.ts`, `inferCommonInsights.ts` |
| `library` | GET, POST (actions: summarize, search, person, avatar, pageDate, link, init, create), PATCH, DELETE | `libraryRepo.ts`, `summarizeLibrary.ts`, `setAvatar.ts`, `pageDate.ts` |
| `network-notes` | GET, PUT | `networkNotesRepo.ts` |
| `network-cleanup` | POST | `networkCleanup.ts` |
| `mention-split` | POST | `mentionSplit.ts` |
| `relation-trend` | POST | `relationTrend.ts` |
| `meeting-brief` | POST | `meetingBrief.ts` |
| `meeting-history` | POST | `logMeetingHistory.ts` |
| `advisor/analyze`, `advisor/plan`, `advisor/suggest`, `advisor/council`, `advisor/council/plan`, `advisor/after` | POST | `advisorCounsel.ts`, `advisorRoute.ts` |
| `advisor/plans` | GET, POST, DELETE | `advisorPlanRepo.ts` |
| `i18n` | GET, POST | `i18nRepo.ts`, `i18nTranslate.ts` |
| `photo` | GET | trả `{url}` signed URL (không 302) |
| `smart-message-peers` | GET | `smartMessagePeers.ts` |
| `smart-profiles` | GET | `smartProfileRepo.ts` |
| `user-by-phone` | GET | `userByPhone.ts` |

- Giữ toàn bộ giới hạn: source text 8000, field 500, strategy/psych_shift 4000, excerpt 240, 80 field/dossier, list 100, bulk delete/demote 40, promote 50, import 1000 (batch 40), meeting history 20, quick-add batch 30, file 50MB, library note 2000, AI summary 1200, network notes 1000/200/40.

### T3.3 Route cho phần smart-contact-ai
- Theo T0.2: port các handler `WEB\app\api\smart-contact-ai\**` mà màn hình cần (contacts CRUD, `scan/card`, `scan/document`, settings, interactions/meetings, notes, duplicates, groups, follow-ups…) vào `sca-api` dưới prefix `/sai/...` (giữ phần path sau `smart-contact-ai/`).
- Google sync: chuyển gọi People API + refresh token lên edge function (không gọi từ app), token mã hoá.

### T3.4 Test API
- Mỗi route ≥1 test (Deno test hoặc gọi qua `supabase functions serve`): happy path + 401 + validate lỗi.
- Done khi: so response JSON với web cho cùng input → cùng shape.

---

## PHASE 4 — Tầng data trên app

### T4.1 Client
- `MOB\lib\sca\http.ts`: `scaFetch(path, init)` → `${EXPO_PUBLIC_SUPABASE_URL}/functions/v1/sca-api/${path}`, gắn Bearer từ session, parse `{error}` thành Error có `status`. Xử lý 401 (đăng xuất), 403, 503 (thông báo "AI chưa cấu hình").

### T4.2 Port 18 hook (giữ query key + optimistic update)
Chép từ `SCA\hooks\` → `MOB\hooks\sca\`, đổi `fetch('/api/sca/...')` thành `scaFetch('...')`:
`useScaDossierList`, `useScaWorkspace`, `useScaAnalysis`, `useScaInlineSave`, `useScaLibrary` (upload 2 bước: `action:init` → `uploadToSignedUrl` bucket `sca-files` → create), `useScaFavorite`, `useScaPin`, `useScaNetworkNotes`, `useScaAdvisor`, `useScaCouncil`, `useScaAssistant`, `useSmartMessagePeers`, `useDossierUpcoming`, `useMentionSplit` (cache AsyncStorage `sca-mention-split-v4`), `useMdUp`/`useContainerWidth`/`useFitTextarea`/`useRowContextMenu` (viết bản RN tương đương bằng `useWindowDimensions`, onLayout…).

### T4.3 Port 6 client lib
`SCA\lib\deleteContacts.ts`, `demoteToSource.ts`, `duplicateContact.ts`, `extractDraft.ts`, `readSmartInputFile.ts` (PDF → `sai/scan/document`), `rememberMeeting.ts` → `MOB\lib\sca\client\`.

### T4.4 Dọn
- Xoá `lib/api.ts`, `lib/sourceHub.ts` phần đã được thay; màn hình cũ sẽ được viết lại ở Phase 6.

---

## PHASE 5 — UI kit theo web

### T5.1 Theme
- Viết lại `MOB\lib\theme.ts` theo Tailwind web: primary `blue-700` (#1d4ed8), tint `blue-50`/`blue-800`; text `slate-900`/`slate-700`/`slate-500`; nền trang `#e9edf3`, `#f6f7fb`; card trắng; violet-600 (AI), emerald (thành công), rose (xoá), amber (yêu thích/cảnh báo); radius xl=12, 3xl=24; touch 44px, row 48px; breakpoint 540 (swipe tabs) và 768 (md).
- Bảng parchment Quân sư từ `SCA\components\advisor\advisorTheme.tsx`: bg `#F6EFE2`, card `#FBF7EE`, panel `#F3E7D1`, gold `#C8A96E`, seal `#9E2A2B`, ink `#231B12`, muted `#6B5842`, bronze `#8A6A32`.
- Màu slot power map: chép `SCA\components\powerSlotStyle.ts`.
- Bỏ tông xanh lá cũ.

### T5.2 Font
- `expo-font` + `@expo-google-fonts/inter`, `@expo-google-fonts/be-vietnam-pro`; Inter cho UI, Be Vietnam Pro cho body; số điện thoại dùng `fontVariant: ['tabular-nums']`.

### T5.3 Primitive (chép hành vi từ file web)
`ScaSheet`, `ScaScreenHeader`, `ScaSwipeTabs`, `ScaDossierShell` (ẩn/hiện side nav, AsyncStorage `sca-nav-hidden`), `FieldEditor`, `FieldSuggestions`, `InlineFieldRow`, `FavoriteStar`, `PersonAvatar`, `PersonContextMenu` (long-press → action sheet), `ScaMic`, `AiGuessChip`, `ScaSaveBar`, `ScaFormActions`. Icon map từ `SCA\components\chrome.ts` (`SCA_TAB_ICONS`, `SCA_FIELD_ICONS`) bằng `lucide-react-native` cùng tên.

### T5.4 i18n
- Port `SCA\i18n\ScaI18nProvider.tsx` (`useScaLang`, `useScaTr`, vòng dịch nền qua `sca-api/i18n`), 7 ngôn ngữ vi/en/zh/ja/ko/th/fr. Thay toàn bộ `lib/strings.ts`.

---

## PHASE 6 — Port màn hình

Mỗi Task: đọc file web liệt kê → viết màn RN → đi hết các hành động trong parity của Task → tick → commit. Tablet (≥768) dùng layout desktop của web (2 cột), phone dùng layout mobile của web.

Cấu trúc route đề xuất (expo-router):
- `app/(app)/sca/index.tsx` — People list (`/sca`)
- `app/(app)/sca/new.tsx` — form người mới (`?new=1`)
- `app/(app)/sca/[id].tsx` — dossier (`?id=`)
- `app/(app)/messages/index.tsx`, `app/(app)/messages/[roomId].tsx`
- các trang smart-contact-ai: `dashboard`, `contacts`, `interactions`, `notes`, `scan-card`, `scan-document`, `integrations`, `settings` theo T0.2.
- Tab bar/rail khớp sidebar web (`WEB\config\sidebarNav.ts`): dashboard, contacts, sca, interactions, messages, settings.

| Task | Màn | File web nguồn (dưới `SCA\components\`) | Parity |
|---|---|---|---|
| T6.1 | People list | `ScaWorkspace.tsx`, `PeopleList.tsx`, `PeopleMobileList.tsx`, `PeopleDesktopList.tsx`, `PersonContextMenu.tsx`, `ShareContactSheet.tsx`, `ContactsTransfer.tsx`, `FavoriteStar.tsx` | A1–A23 |
| T6.2 | Quick Add | `ScaQuickAddSheet.tsx`, `QuickAddContact.tsx`, `QuickAddBatch.tsx` | A24–A29 |
| T6.3 | Smart Input | `SmartInputCard.tsx`, `ScaMic.tsx` | A30–A37 |
| T6.4 | Form người mới | `ManualForm.tsx`, `ScaManualTab.tsx`, `IdentityCard.tsx`, `FieldEditor.tsx`, `FieldSuggestions.tsx`, `ScaFormActions.tsx`, `ScaSaveBar.tsx` | A38–A46 |
| T6.5 | Dossier shell + header | `SavedDossier.tsx`, `ScaDossierShell.tsx`, `ScaScreenHeader.tsx`, `ScaSwipeTabs.tsx`, `DossierOverview.tsx`, `PortraitStrip.tsx`, `PortraitPicker.tsx`, `AnalyzeChoiceSheet.tsx`, `AnalysisReviewSheet.tsx` | A47–A55 |
| T6.6 | Tab Profile | `ProfileTab.tsx`, `inline\InlineIdentityCard.tsx`, `inline\InlineFieldRow.tsx`, `tabs\AiWrittenPanels.tsx` | A56–A59 |
| T6.7 | Tab Personality | `PsychInbox.tsx`, `CommunicationProfile.tsx`, `tabs\AiProposalList.tsx`, `AiGuessChip.tsx` | A60–A64 |
| T6.8 | Tab Motive | `MotiveHeaderCard.tsx`, `MotiveNeedsPyramid.tsx` | A65–A68 |
| T6.9 | Tab Relations (power map) | `inline\InlinePowerMap.tsx`, `PowerMap.tsx`, `PowerNetworkCanvas.tsx`, `PowerGroupNode.tsx`, `PowerSlotPanel.tsx`, `PowerSlotEditor.tsx`, `PowerSlotHoverCard.tsx`, `PowerPersonRow.tsx`, `PowerPersonBasic.tsx`, `PowerPersonPicker.tsx`, `PowerPersonNotes.tsx`, `PowerResources.tsx`, `PowerAddRelation.tsx`, `PowerMergeSheet.tsx`, `PowerAiCleanupSheet.tsx`, `PromoteMention.tsx`, `MentionedPeople.tsx` | A69–A84 |
| T6.10 | Tab History | `RelationTimelineBoard.tsx`, `RelationMilestoneSheet.tsx`, `RelationTrendChart.tsx`, `HistoryPane.tsx`, `HistoryBoard.tsx`, `UpcomingMeetings.tsx` | A85–A94 |
| T6.11 | Tab Strategy | `StrategyPlanBoard.tsx`, `StrategyDirection.tsx` | A95–A103 |
| T6.12 | Tab Quân sư | `advisor\AdvisorTab.tsx`, `AdvisorPicker.tsx`, `AdvisorSteps.tsx`, `AdvisorPlan.tsx`, `AdvisorCouncilPanel.tsx`, `AdvisorPrepPanel.tsx`, `AdvisorAfterPanel.tsx`, `AdvisorHistorySheet.tsx`, `AdvisorAvatar.tsx`, `tabs\AiWrittenPanels.tsx` (CounselPanel). Ảnh 12 quân sư: giữ `MOB\assets\advisors\*.jpg` | A104–A116 |
| T6.13 | Tab Library | `LibraryTab.tsx`, `LibraryAddSheet.tsx`, `LibraryEditSheet.tsx`, `LibraryWebSheet.tsx`, `PersonEventsBoard.tsx` | A117–A134 |
| T6.14 | Trợ lý AI nổi | `assistant\ScaAssistantHost.tsx`, `ScaAssistantPanel.tsx`, `ScaAssistantMessageItem.tsx`, `ScaAssistantPeople.tsx` + `SCAI` `ProposalCard`; ảnh `/images/sca/smart-ai-chatbot.jpg` | A135–A145 |
| T6.15 | Tin nhắn | `messages\ScaMessagesClient.tsx`, `messages\ScaMessageThread.tsx`, `ScaMessageButton.tsx`; chat thật giữa user app (Supabase Realtime), match số điện thoại qua `sca_user_id_by_phone(s)`. Bỏ toggle "ghi như tôi/như họ" cũ | A146–A150 |
| T6.16 | Meeting prep | `meeting\MeetingPrepPanel.tsx`, `meeting\MeetingPrepBrief.tsx`, `SCAI\...\ScaCalendarEventLauncher.tsx`; date-time picker thật (`@react-native-community/datetimepicker`), xử lý timezone local (sửa lỗi lệch UTC hiện tại) | A151–A159 |
| T6.17 | Settings + ngôn ngữ | `SCA\i18n\ScaLanguageSettings.tsx` + trang settings SCAI | A160 |
| T6.18+ | Các trang smart-contact-ai | theo Phụ lục C (T0.2): dashboard, contacts/Sources, scan-card, scan-document, notes, interactions, integrations (Google, file import CSV/VCF/Excel), relationship-map | C-* |

Dọn sau Phase 6: xoá màn/route/component cũ không còn dùng (`app/(app)/smart.tsx`, `sources.tsx`, `app/person/[id].tsx`, `app/source-contact/[id].tsx`, `components/tabs/*` cũ…), bỏ tài khoản demo điền sẵn + hiện mật khẩu ở `app/login.tsx`, bỏ chuỗi "mai làm tiếp".

**Không port** (web cũng không dùng): `HistoryLog.tsx`, `LibraryLinkSheet.tsx`, `RelationBoard.tsx`, `ReviewBoard.tsx`, `SavedPersonCard.tsx`, `ScaSidebarPeople.tsx`, `InfluenceMapTab.tsx`, `ChatComposer.tsx`.

---

## PHASE 7 — Kiểm tra cuối

1. `npm test` (core + client) và test `sca-api` pass; `npx tsc --noEmit` sạch.
2. So giao diện: mở web CRM `/sca` và app (Expo web 390px + 1024px, emulator Android) cùng một dossier, chụp màn hình từng tab (Playwright cho web + Expo web), đặt cạnh nhau trong `docs/port/screens/`. Lệch bố cục/chữ/màu → sửa.
3. Đi hết 160 hành động + Phụ lục C trên emulator; tick parity.
4. Build `eas build --profile preview` cài APK chạy thử.
5. Done khi `docs/port/sca-parity.md` 100% ☑ (mục ⚠ phải có lý do được chủ dự án chấp nhận).

---

## Phụ lục A — 160 hành động của module /sca (nguồn: kiểm kê web)

`C\` = `SCA\components\`, `H\` = `SCA\hooks\`, `L\` = `SCA\lib\`.

**S1 People list**
A1 Tìm theo chữ — `dossierMatchesQuery` (name, alias, phone, title, company, sector, birth_date) — `C\PeopleList.tsx`
A2 Tìm bằng giọng nói — `C\ScaMic.tsx`
A3 Xoá ô tìm — `C\PeopleMobileList.tsx`/`PeopleDesktopList.tsx`
A4 Chip lọc `SCA_LIST_FILTERS`: all, recent (14 ngày), favorite, company; sắp xếp `sortDossiers` (ghim trước, mới nhất)
A5 Mở người — `goPerson`
A6 Thêm thủ công — `scaNewPersonHref` → `startManual`
A7 "AI thêm nhanh" — mở Smart Input sheet
A8 Quick add — `openQuickAdd`
A9 Gọi điện — `tel:`
A10 Yêu thích bật/tắt (optimistic) — `H\useScaFavorite.ts`
A11 Ghim/bỏ ghim — `H\useScaPin.ts`
A12 Chia sẻ (copy text) — `dossierShareText` — `C\ShareContactSheet.tsx`
A13 Nhân bản (" (bản sao)") — `L\duplicateContact.ts`
A14 Menu ngữ cảnh (long-press) — `H\useRowContextMenu.ts`
A15 Vào chế độ chọn nhiều
A16 Chọn tất cả
A17 Hàng loạt "Về Sources" (≤40, confirm) — `L\demoteToSource.ts`
A18 Hàng loạt xoá (≤40, confirm liệt kê tên) — `L\deleteContacts.ts`
A19 Đưa 1 người về Sources (confirm)
A20 Xoá 1 người
A21 Xuất JSON (`smart-contact-export` v1) — `SCA\core\contactsTransfer.ts`
A22 Nhập JSON (batch 40, ≤1000, hiện created/skipped/failed) — `C\ContactsTransfer.tsx`
A23 Thử lại khi lỗi tải — `refetch`

**Quick Add**
A24 Chọn đích: source / smart / both
A25 Chip ngành `SCA_QUICK_SECTORS`
A26 Lưu 1 người (validate alias hoặc họ tên, email hợp lệ; source→contacts, smart→dossiers, both→tạo source rồi promote)
A27 Chế độ batch, thêm/xoá dòng (≤30)
A28 Lưu batch
A29 Mở contact vừa tạo

**Smart Input**
A30 Dán text · A31 Gõ text · A32 Đọc chính tả trực tiếp · A33 Đính kèm tài liệu (text đọc local, PDF → scan/document) · A34 Scan ảnh danh thiếp (scan/card) · A35 Chọn đích: người mới hoặc dossier có sẵn · A36 Phân loại `extractScaDraft` (POST extract) · A37 Áp dụng preview `applyPreview` → `setPendingScaDraft`/`applyScaDraft`

**S2 Form người mới**
A38 Sửa field (sửa hypothesis → thành fact) · A39 Chip gợi ý · A40 Đổi section/tab · A41 Thêm/xoá dòng lịch sử · A42 Thêm/xoá sự kiện đời · A43 Thêm/xoá người được nhắc · A44 Xoá form (confirm) · A45 Lưu (`hasRequiredIdentity`) · A46 Về danh sách

**S3 Dossier header**
A47 Back · A48 Đổi tab / vuốt (<540px) · A49 Ẩn/hiện side nav (lưu `sca-nav-hidden`) · A50 Yêu thích · A51 Về Sources · A52 "AI thêm nhanh" khoá theo người (chỉ tab profile) · A53 Phân tích AI 3 lựa chọn (dữ liệu hiện có / thêm thông tin / smart add) · A54 Xem preview phân tích, tick đề xuất, áp dụng (PUT analyze accept), nhảy tới tab đích · A55 Chọn hình mẫu lịch sử (self/ai/confirmed)

**Tab Profile**
A56 Sửa inline (PATCH full fields) · A57 Gọi điện · A58 Lấy số điện thoại từ source contact · A59 Sửa điểm mạnh/hạn chế/ghi chú

**Tab Personality**
A60 Chấp nhận đề xuất AI · A61 Sửa rồi chấp nhận · A62 Từ chối · A63 Sửa section tâm lý inline (8 section) · A64 Chấp nhận chip đoán/gợi ý (CommunicationProfile DISC/VAKAD chỉ đọc)

**Tab Motive**
A65 Gọi · A66 Mở Zalo (`zaloHref`) · A67 Sửa tầng tháp nhu cầu + tag + note · A68 Áp dụng gợi ý động lực AI (merge rồi reject proposals)

**Tab Relations**
A69 Pan/pinch/drag canvas · A70 Mở slot (8 slot: approver, respected, advisor, aligned, introducer, rival, trusted, influences; `above`→approver) · A71 Thêm người vào slot · A72 Sửa người trong slot · A73 Xoá người khỏi slot · A74 Lưu bản đồ · A75 Huỷ sửa · A76 Thêm người được nhắc · A77 Sửa/xoá người được nhắc · A78 Đưa người được nhắc vào slot · A79 Gộp 2 người (`networkMerge.ts`) · A80 AI dọn dẹp (network-cleanup) · A81 Tạo contact từ tên (quick add điền sẵn, 1 hoặc nhiều) · A82 Mở dossier người đã biết · A83 Sửa network notes (highlight, resources, note, company, title, sector, phone — PUT network-notes) · A84 Kéo giãn độ rộng list (lưu storage); tên được tách tự động `useMentionSplit`

**Tab History**
A85 Thêm mốc thân thiết · A86 Sửa mốc · A87 "AI phân tích" xu hướng (relation-trend, lưu dòng `#ai|`) · A88 Thêm tương tác (meet/call/message/email/other) · A89 Sửa · A90 Xoá · A91 Tìm tương tác · A92 Lọc theo loại · A93 Chuyển tương tác sang sự kiện đời · A94 Tạo sự kiện lịch từ cuộc gặp sắp tới

**Tab Strategy** (JSON v1 trong field `strategy`)
A95 Chọn mục tiêu (acquaint, maintain, business, partner, learn, other) · A96 Trạng thái quan hệ (new, met, cooperating, close) · A97 Sửa "mình cho"/"họ cho" · A98 Thêm hành động (task/event, có ngày) · A99 Sửa/xoá hành động · A100 Chạm trạng thái xoay todo→doing→done · A101 Tạo sự kiện lịch · A102 Áp dụng kế hoạch AI gợi ý · A103 Mở timeline

**Tab Quân sư**
A104 Chọn mode (single, council, prep, after) · A105 Chọn 1 trong 12 quân sư (mặc định gia_hu) · A106 Phân tích 5 bước · A107 Thêm ghi chú riêng vào bước · A108 Tạo kế hoạch · A109 AI gợi ý quân sư · A110 Hội đồng 2–3 người (mặc định gia_hu + ton_quyen) · A111 Kế hoạch hội đồng · A112 Brief chuẩn bị gặp + copy · A113 Ghi chú sau gặp (tuỳ chọn thêm thành dòng lịch sử) · A114 Lưu kế hoạch · A115 Mở danh sách/1 kế hoạch đã lưu · A116 Xoá kế hoạch đã lưu

**Tab Library**
A117 Upload file (init → signed upload → create) · A118 Thêm link (đọc ngày đăng `pageDate`) · A119 Dán từ clipboard · A120 Thêm ghi chú/bài viết · A121 Sửa item · A122 Tìm · A123 Lọc loại (file, image, link, article, note) · A124 Ghim · A125 AI tóm tắt · A126 Dùng làm avatar · A127 Mở (signed URL) · A128 Tải xuống · A129 Xoá (confirm) · A130 Tìm người trên web (theo tên/số ĐT) · A131 Thêm kết quả web · A132 Tick item rồi phân tích → AnalysisReviewSheet · A133 Thêm/sửa/xoá sự kiện đời · A134 Chấp nhận/từ chối đề xuất life_event

**Trợ lý AI**
A135 Mở nút nổi · A136 Gửi tin (POST assistant; 503 → fallback `detectIntent` rule-based) · A137 Prompt mẫu · A138 Xác nhận ghi (ProposalCard) · A139 Từ chối ghi · A140 "Thêm vào Smart" (promote) · A141 Đổi intent (search/add/opportunity) · A142 Chạy lại/mở rộng tìm · A143 Lưu chat vào Ghi chú · A144 Mở Ghi chú · A145 Mở người từ kết quả
(9 read tool: search_people, get_profile, find_smart_duplicates, scan_source_duplicates, find_opportunity, list_follow_ups, list_groups, find_common, show_people. 22 write tool: update_smart_profile, create_smart_person, set_smart_favorite, merge_smart_profiles, promote_to_smart, demote_from_smart, create_contact, update_contact, delete_contact, set_contact_visibility, add_tags, set_notes, create_contact_note, create_personal_note, add_group_members, create_relation, delete_relation, create_follow_up, complete_follow_up, log_interaction, resolve_duplicate, ignore_duplicate.)

**Tin nhắn**
A146 Tải/mở phòng · A147 Bắt đầu DM với Smart contact có tài khoản (match số ĐT) · A148 Mở thread · A149 Gửi tin · A150 Nút "Nhắn tin" từ dossier/meeting (user-by-phone)

**Meeting prep**
A151 Đặt lại · A152 Sửa cuộc gặp · A153 Xoá · A154 Chọn người · A155 Mở dossier · A156 Nhắn tin · A157 Gọi · A158 Tạo AI brief · A159 Copy brief
(Khi lưu sự kiện lịch → `rememberMeetingOnContacts` POST meeting-history.)

**Settings**
A160 Đổi ngôn ngữ SCA (7 ngôn ngữ, dịch thiếu qua i18n)

## Phụ lục B — Luồng nghiệp vụ phải giữ đúng

1. Phase workspace: `list` → `review` (manual, có sourceText + fields) → `saved`. `?new=1` → `startManual` lấy draft AI đang chờ; `?id=` → `openDossier` merge draft cho id đó (`takePendingScaDraftFor`).
2. Vòng đời contact (`sca_smart_profiles.status`): `source` →promote→ `smart_active`; demote: dossier `archived_at`, profile về `source` giữ `dossier_id`; xoá: profile về `source`, `dossier_id=null`, xoá cứng dossier + library + notes + plans. Promote quyết định theo `evaluatePromoteRow` (reuse, reactivate, not_found, need_identity, pending_dup, create), ≤50, gợi ý bulk từ 20.
3. `data_status`: unprocessed, valid, needs_data, suspected_dup, merged, discarded (`core/quality.ts`).
4. Field `{key, value, kind, excerpt}`, kind = fact/observation/hypothesis; 52 key `SCA_FIELD_KEYS`; field có ngày: interaction, life_event, priority.
5. Đề xuất AI: accept / edit+accept / reject; preview chỉ áp dụng mục được tick; key đề xuất được: `SCA_PROPOSABLE_KEYS`.
6. Tab mode: profile/history/library = nhập tay; personality/motive/relations/strategy = AI hỗ trợ; counsel = AI sinh.
7. Timeline quan hệ (`psych_shift`): `~date|relation|coop|trend|note` + `#ai|comment`; relation new/social/close/bonded/broken; coop none/working/done; trend start/up/steady/down/recover/unknown.
8. Lịch sử tương tác: `Ngày: dd/mm/yyyy\nLoại: <kind>\n<title>\n<body>`.
9. Power map: sửa chưa lưu cho tới khi bấm Lưu/Huỷ.

## Phụ lục C — smart-contact-ai
(Cursor điền ở T0.2.)
