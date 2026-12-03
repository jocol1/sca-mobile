# Smart Contact (SCA Mobile)

Ứng dụng Android standalone cho module **Smart Contact AI** — UI theo rail SCA trên web (Dashboard, Contact Source, Smart Contact, Lịch gặp gỡ, Tin nhắn, Cài đặt).

- **Stack:** Expo 58 · React Native · Expo Router · TypeScript · TanStack Query · Supabase  
- **Backend:** project Supabase riêng (Auth, Postgres + RLS, Edge Functions) — **không** phụ thuộc CRM  
- **Brand:** leaf green `#2E933C` (không branding TN/CRM)

## Tính năng theo tab

| Tab | Nội dung |
|-----|----------|
| **Dashboard** | KPI tổng quan (Smart / Source / mới 7 ngày / thiếu SĐT / lịch / hội thoại) |
| **Contact Source** | Danh bạ nguồn — nhập tay, quét danh thiếp, tạo list, import Excel/CSV/VCF (chọn file), tích hợp Google |
| **Smart Contact** | Hồ sơ đã promote; thêm tay / AI / quét |
| **Lịch gặp gỡ** | Cuộc hẹn gắn hồ sơ |
| **Tin nhắn** | Thread + tin nhắn theo Smart Contact |
| **Cài đặt** | Ngôn ngữ, tài khoản, đăng xuất |

Auth: email/password + Google OAuth (scheme `sca://`).

## Yêu cầu

- Node.js 20+  
- Android Studio / SDK (khi build native)  
- Tài khoản Supabase + Google OAuth **Web** client  

## Chạy local

```bash
cp .env.example .env
# Điền EXPO_PUBLIC_SUPABASE_URL và EXPO_PUBLIC_SUPABASE_ANON_KEY

npm install
npx expo start
```

Mở trên emulator/device (Expo Go hoặc `npx expo run:android`).

### Biến môi trường

Xem `.env.example`:

```env
EXPO_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
EXPO_PUBLIC_SUPABASE_ANON_KEY=your-anon-key
# Google Contacts + cùng Web client với Supabase Auth
EXPO_PUBLIC_GOOGLE_CLIENT_ID=....apps.googleusercontent.com
```

**Không** commit file `.env`.

### Google OAuth (tránh lỗi ủy quyền)

1. Google Cloud → Credentials → **Web client** → Authorized redirect URIs:
   - `https://<project-ref>.supabase.co/auth/v1/callback`
   - `sca://source-google` (đồng bộ Contacts)
2. Đẩy Client ID/Secret lên Supabase:

```bash
npm run auth:google
```

Khi cần push config khác, dùng `npm run config:push` (tự kèm Google env — tránh ghi đè Client ID thành chuỗi `env(...)`).

App redirect cố định: `sca://auth/callback` (đã có trong Auth allow-list).

## Supabase

Migrations nằm trong `supabase/migrations/`. Edge Functions (ví dụ `ai-extract` có vision) trong `supabase/functions/`.

```bash
npx supabase link --project-ref <ref>
npx supabase db push
npx supabase functions deploy ai-extract
```

Admin web (cấu hình AI provider) trong thư mục `admin/` nếu dùng.

## Build APK (release)

Project native thường build qua thư mục Android đã prebuild (local). Ví dụ:

```bash
npx expo prebuild --platform android
cd android
./gradlew assembleRelease
```

APK output: `android/app/build/outputs/apk/release/`.

Chi tiết store: xem `PLAY.md` (nếu có).

## Cấu trúc thư mục

```
app/                 # Expo Router screens (tabs + source-*)
components/          # UI dùng chung (DirectoryAddMenu, ContactListRow, …)
lib/                 # api, auth, sourceHub, theme, strings
supabase/            # migrations + edge functions
admin/               # trang admin AI (Next nhẹ)
scripts/             # helper setup auth / Google
```

## License

Xem `LICENSE`.
