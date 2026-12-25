# AI Agent Mastery — Web App Học Tập & Đồng Bộ Đa Thiết Bị

Trang web học **AI Agent từ con số 0** (tối ưu cho nền tảng **C# → Python**, lịch học **4 giờ/ngày T2–T6** và **Checkpoint T7–CN**, trọng tâm **Coding Assistant** & **Workflow Automation**).

## Tính năng chính
- **Lộ trình trực quan (Roadmap):** 4 tuần / 6 giai đoạn kèm thanh tiến độ, điểm trung bình Quiz và nút **Tiếp tục học** đúng bài đang dở.
- **Trình xem bài học (Lesson Viewer):** Lý thuyết cô đọng, sơ đồ luồng trực quan, code mẫu Python (có nút Copy), **Quiz chấm điểm tự động**, **Checklist Lab**, và ô **Bài làm / Ghi chú** tự động lưu.
- **Đồng bộ đa thiết bị (Offline-first + Supabase):** Lưu tức thì vào `localStorage` và tự động đồng bộ hai chiều (Last-Write-Wins theo `updated_at`) lên **Supabase PostgreSQL** có bảo mật **Row Level Security (RLS)**.
- **Sao lưu thủ công:** Xuất/nhập toàn bộ tiến độ dưới dạng file `.json`.

## Cấu trúc thư mục
- [index.html](index.html) — Giao diện ứng dụng (thuần HTML/CSS/JS, chạy trực tiếp trên GitHub Pages không cần bước build).
- [styles.css](styles.css) — Giao diện tối hiện đại, responsive cho cả PC và điện thoại.
- [js/config.js](js/config.js) — Nơi điền `SUPABASE_URL` và `SUPABASE_ANON_KEY`.
- [js/data/curriculum.js](js/data/curriculum.js) — Toàn bộ nội dung lộ trình 4 tuần, bài học, quiz và lab.
- [js/services/sync.js](js/services/sync.js) — Engine lưu trữ offline và đồng bộ với Supabase.
- [js/app.js](js/app.js) — Điều khiển giao diện Roadmap, Lesson Viewer và Modal đồng bộ.
- [supabase/schema.sql](supabase/schema.sql) — Câu lệnh SQL tạo bảng `profiles`, `lesson_progress` và các chính sách RLS.

---

## Hướng dẫn Thiết lập Supabase (3 phút)
1. Tạo tài khoản & project miễn phí tại [supabase.com](https://supabase.com).
2. Vào **SQL Editor → New Query**, dán toàn bộ nội dung file `supabase/schema.sql` và bấm **Run**.
3. Vào **Project Settings → API**, copy **Project URL** và **anon public key** dán vào file `js/config.js`:
   ```js
   window.APP_CONFIG = {
     SUPABASE_URL: 'https://your-project-id.supabase.co',
     SUPABASE_ANON_KEY: 'your-anon-public-key',
     APP_VERSION: '1.0.0',
     STORAGE_KEY: 'ai_agent_hub_state_v1'
   };
   ```
4. Cấu hình đăng nhập:
   - **Email & Password:** Bật sẵn trong Supabase (**Authentication → Providers → Email**). *(Mẹo: Nếu muốn đăng ký xong vào học ngay không cần chờ xác nhận email, bạn có thể tắt tạm "Confirm email" trong Authentication → Providers → Email).*
   - **Đăng nhập Google (tùy chọn):** Bật trong **Authentication → Providers → Google**, và nhớ thêm URL GitHub Pages của bạn (ví dụ `https://<username>.github.io/<repo-name>/`) vào **Authentication → URL Configuration → Redirect URLs**.

## Hướng dẫn Đưa lên GitHub Pages (Mở trên cả PC & Điện thoại)
1. Tạo repository mới trên GitHub (ví dụ `ai-agent-learning`) và push toàn bộ thư mục này lên nhánh `main`.
2. Trên GitHub, vào **Settings → Pages**.
3. Tại mục **Build and deployment → Source**, chọn **Deploy from a branch**, chọn nhánh **`main`** và thư mục **`/ (root)`**, rồi bấm **Save**.
4. Chờ ~1 phút để GitHub cấp đường dẫn dạng `https://<username>.github.io/ai-agent-learning/`.
5. Mở link đó trên máy tính hoặc điện thoại, đăng nhập cùng 1 tài khoản Supabase là toàn bộ tiến độ, điểm Quiz và bài làm tự động đồng bộ!
