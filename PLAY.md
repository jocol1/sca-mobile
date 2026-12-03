# Đưa Smart Contact lên CH Play

Tài khoản Play Console **cá nhân** (25 USD, xác minh danh tính). Tài khoản mới bắt buộc closed testing trước khi xin Production.

## Build

1. Copy `.env.example` → `.env` (URL API + anon key Supabase, cùng project với CRM).
2. `npx eas-cli login`
3. `npx eas-cli build:configure` (một lần)
4. `npx eas-cli build -p android --profile production` → file `.aab`
5. Tải backup keystore từ EAS, cất riêng. Mất keystore thì không cập nhật được app.

Bản thử nội bộ: `npx eas-cli build -p android --profile preview` (APK).

## Closed testing (bắt buộc với tài khoản cá nhân)

1. Play Console → Testing → Closed testing → tạo track.
2. Upload `.aab`.
3. Thêm **ít nhất 12 tester** (Gmail), họ phải **cài và mở app**.
4. Giữ track chạy **14 ngày liên tục**, rồi mới xin Production.

## Hồ sơ store

- Chính sách bảo mật: URL công khai (trang trên web CRM).
- Data safety: tài khoản (email), ảnh/camera nếu dùng Scan trong Smart Input. Không xin danh bạ máy.
- Ảnh màn hình: copy đúng UI `/sca` trên điện thoại (danh sách, hồ sơ, thêm người).
- App access: tài khoản demo để reviewer đăng nhập.

## Reviewer cần làm được

Đăng nhập → danh sách liên hệ → mở hồ sơ → thêm người (form hoặc Smart Input).
