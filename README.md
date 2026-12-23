# ECON STUDY — Nền tảng Học tập & Ôn thi Đại học Khối Kinh tế

**ECON STUDY** là nền tảng học tập, quản lý tài liệu, flashcard lặp lại ngắt quãng (SM-2), luyện đề & thi trực tuyến (TP1 / TP2 / TP3 / Kết thúc học phần), không gian tập trung (Pomodoro / Stopwatch / Countdown), thư viện nhạc nền tự quản lý và trợ lý AI học thuật dành cho sinh viên khối ngành **Kinh tế, Quản trị, Kinh doanh, Tài chính, Marketing, Kế toán, Luật kinh doanh**.

> **Lưu ý triển khai**: Tài liệu này hướng dẫn cấu hình đầy đủ để đưa hệ thống lên môi trường production trên **Supabase** và **Vercel**. Việc triển khai trực tiếp (live deployment) chưa được thực hiện tự động khi chưa có thông tin xác thực (credentials) dự án.

---

## 1. Kiến trúc hệ thống & Saltmoor CRM Design System

### Công nghệ cốt lõi
- **Frontend**: React 18, Vite 5, TypeScript (`strict: true`), Tailwind CSS, React Router v6, Lucide React, Recharts, React Hook Form + Zod, TanStack Query v5.
- **Xử lý học liệu & công thức**: `pdfjs-dist` (worker đóng gói local qua `?url`, không dùng CDN ngoài), `mammoth` (`.docx`), `jszip` (`.pptx`), `xlsx` (`.xlsx`/`.csv`), `react-markdown` + `remark-gfm`, `katex`.
- **Backend duy nhất**: **Supabase** (PostgreSQL, Auth + TOTP MFA, Row Level Security, Private Storage Buckets, Database Functions/RPCs `SECURITY DEFINER`, Deno Edge Functions). Không sử dụng Firebase, MongoDB, MySQL hay `localStorage` làm cơ sở dữ liệu.

### Hệ thống giao diện Saltmoor CRM
- **Bảng màu chuẩn (Light / Dark Mode)**:
  - Background: `#F7F8F7` / `#0F1412` (`--bg-app`)
  - Surface: `#FFFFFF` / `#171F1C` (`--bg-surface`)
  - Primary Accent: `#168F78` / `#22B095` (`--color-primary`)
  - Primary Light: `#E4F3EF` / `#16332C` (`--color-primary-light`)
  - Text Primary: `#202925` / `#ECF1EE` (`--text-primary`)
  - Text Secondary: `#7B8580` / `#99A6A0` (`--text-secondary`)
  - Border: `#E8ECE9` / `#2A3631` (`--border-default`)
- **Typography**: `Be Vietnam Pro` & `Inter`, thiết kế phẳng tinh gọn (`1px solid var(--border-default)`, `rounded-xl`), không lạm dụng gradient hay hiệu ứng neon.
- **Layout Shell**:
  - **Sidebar**: Hỗ trợ thu gọn/mở rộng (`256px` / `72px`) trên desktop và Mobile Drawer (`< 1024px`) với 6 nhóm điều hướng (`Overview`, `Learning`, `Exam Center`, `Study Workspace`, `Personal`, và `Admin` chỉ hiển thị khi `role === 'admin'`).
  - **Navbar**: Breadcrumb, Global Search (`Ctrl+K` gọi RPC `global_search`), Thông báo, Chuyển đổi Light/Dark Mode, Avatar & User Dropdown.
  - **Persistent Mini Music Player**: Gắn với `MusicContext` ở cấp toàn ứng dụng, giữ nguyên trạng thái phát khi chuyển trang, không tự động phát trước khi có tương tác người dùng, hỗ trợ `<video>` chế độ chỉ phát âm thanh cho `.mp4`/`.mov` và kênh Ambient Sounds độc lập.

### Cấu trúc thư mục
```text
├── index.html
├── package.json
├── vercel.json                  # SPA rewrite + Cache + Security Headers
├── .env.example                 # Chỉ khai báo biến public VITE_SUPABASE_*
├── src/
│   ├── components/              # ui/, layout/, learning/, exam/, workspace/, music/, ai/, admin/
│   ├── contexts/                # AuthContext, ThemeContext, ToastContext, MusicContext, TimerContext
│   ├── hooks/                   # React Query hooks & signed URL hooks
│   ├── pages/                   # auth/, dashboard/, learning/, exam/, workspace/, personal/, admin/
│   ├── routes/                  # AppRouter, ProtectedRoute, AdminRoute (AAL2 gate)
│   ├── services/                # supabase.ts, CRUD services, documentParser, questionImportExport, aiService
│   ├── styles/                  # index.css (Saltmoor tokens)
│   ├── types/                   # database.ts, domain.ts
│   ├── utils/                   # timerMath, mediaValidator, fileValidator, sm2, duplicateDetector, formatters
│   ├── test/                    # Vitest setup
│   └── __tests__/               # Bộ kiểm thử tự động unit/integration
└── supabase/
    ├── migrations/              # 0001..0006 SQL migrations có kiểm soát phiên bản
    ├── seed.sql                 # 17 môn học, 8 chương Quản trị học, câu hỏi, đề mẫu, glossary, flashcard, badges
    └── functions/               # _shared/, submit-exam, ai-assistant, admin-actions
```

---

## 2. Cấu hình Biến môi trường & Bí mật (Environment & Secrets)

### Biến môi trường Frontend (`.env.local` / Vercel Environment Variables)
Sao chép `.env.example` thành `.env` (hoặc `.env.local`) cho môi trường phát triển:

```env
VITE_SUPABASE_URL=https://your-project-ref.supabase.co
VITE_SUPABASE_ANON_KEY=your-supabase-anon-key
```

> **Quy tắc bảo mật**: Tuyệt đối **không** đặt `SUPABASE_SERVICE_ROLE_KEY`, `AI_API_KEY` hay bất kỳ khóa bí mật nào vào tệp `.env` với tiền tố `VITE_` hoặc trong mã nguồn `src/`.

### Bí mật phía Server cho Supabase Edge Functions
Cấu hình các secrets trực tiếp trên Supabase Project (chỉ khả dụng trong môi trường Deno Edge Functions):

```bash
supabase secrets set \
  SUPABASE_SERVICE_ROLE_KEY="your-service-role-key" \
  AI_API_KEY="your-openai-compatible-api-key" \
  AI_API_URL="https://api.openai.com/v1/chat/completions" \
  AI_MODEL="gpt-4o-mini"
```

- Nếu chưa cấu hình `AI_API_KEY`, hàm `ai-assistant` sẽ trả về HTTP `503` (`AI_NOT_CONFIGURED`) an toàn, không làm sập ứng dụng hay rò rỉ thông tin cấu hình.

---

## 3. Khởi tạo Cơ sở dữ liệu Supabase, Migrations, Seed & Edge Functions

### Cài đặt & Liên kết Supabase CLI
```bash
npm install -g supabase
supabase login
supabase link --project-ref <your-project-ref>
```

### Thứ tự chạy SQL Migrations (`supabase/migrations/`)
Chạy qua `supabase db push` (hoặc thực thi tuần tự trong **Supabase SQL Editor** theo đúng thứ tự):

1. `0001_core_users_security.sql` — Bảng `profiles`, `user_settings`, `notifications`, `audit_logs`, `security_events`, `admin_activity_logs`, `edge_rate_limits`; các hàm bảo mật (`is_admin_mfa()`, `is_teacher_or_admin()`, `handle_new_user()`, `guard_profile_privilege_columns()`, `audit_row_change()`).
2. `0002_academics_documents.sql` — Bảng `subjects`, `chapters`, `glossary_terms`, `flashcards`, `flashcard_reviews`, `study_documents`, `document_bookmarks`, `document_notes`, `personal_notes` và RLS policies.
3. `0003_questions_exams.sql` — Bảng `questions`, `question_solutions` (cấm Student `SELECT`), `question_favorites`, `question_bookmarks`, `question_error_reports`, `exams` (hỗ trợ cấu hình `chapter_ids UUID[]` độc lập cho `tp1`, `tp2`, `tp3`, `final`), `exam_questions`, `exam_attempts`, `exam_answers`, cùng trigger chống sửa điểm (`guard_exam_attempt_grading`, `guard_exam_answer_grading`).
4. `0004_workspace_music_gamification.sql` — Bảng `study_sessions`, `timer_states`, `study_goals`, `planner_events`, `study_streaks`, `achievement_badges`, `user_badges`, `music_tracks`, `music_playlists`, `music_playlist_items`, `ambient_sounds`, `user_music_preferences`.
5. `0005_storage_buckets_policies.sql` — Tạo 5 private buckets (`study-materials`, `music`, `ambient-sounds`, `music-covers`, `avatars`) kèm Storage RLS policies (mọi file đều truy cập qua Signed URL có thời hạn).
6. `0006_functions_and_rpcs.sql` — Các hàm RPC `SECURITY DEFINER`: `evaluate_question_answer`, `start_exam_attempt`, `get_exam_paper`, `reveal_practice_answer`, `grade_exam_attempt`, `get_attempt_review`, `get_question_study_solution`, `update_study_streak`, `global_search`, `check_rate_limit`, `log_audit_event`, và gắn trigger audit logs.

### Nạp dữ liệu khởi tạo mẫu (`supabase/seed.sql`)
```bash
psql "$SUPABASE_DB_URL" -f supabase/seed.sql
```
*(Hoặc sao chép nội dung `supabase/seed.sql` và chạy trong **Supabase SQL Editor**.)*

Tệp `seed.sql` sử dụng `ON CONFLICT DO NOTHING` (an toàn chạy lại), khởi tạo:
- **17 môn học** khối Kinh tế (`QTH`, `KTVM1`, `KTVM2`, `KTL`, `NLKT`, `KTTC`, `TCDN`, `TTTC`, `QTNL`, `MKT`, `QTCL`, `QTVH`, `KDQT`, `PLKD`, `XSTK`, `QTTC`, `KSDN`).
- **8 chương chi tiết** cho môn **Quản trị học (`QTH`)** (lý thuyết Markdown, điểm trọng tâm, khái niệm, công thức, ví dụ, câu hỏi ôn tập, bài tập).
- **Ngân hàng câu hỏi mẫu** (bao phủ đầy đủ 8 loại câu hỏi), **4 đề thi mẫu TP1 / TP2 / TP3 / Kết thúc học phần** với phạm vi `chapter_ids` độc lập, **Thuật ngữ**, **Flashcards** và **8 Huy hiệu thành tích**.

### Triển khai 3 Edge Functions (`supabase/functions/`)
```bash
supabase functions deploy submit-exam
supabase functions deploy ai-assistant
supabase functions deploy admin-actions
```

- `submit-exam`: Xác thực JWT, rate limit (`20 req/60s`), kiểm tra hạn giờ + 30s grace window, xử lý `auto_submit_on_timeout`, gọi `grade_exam_attempt` chấm điểm hoàn toàn phía server.
- `ai-assistant`: Kiểm tra JWT, rate limit (`15 req/60s` và `60 req/3600s` cho tác vụ nặng), kiểm tra `AI_API_KEY`, chặn giải thích câu hỏi khi sinh viên đang làm bài thi chính thức, ép `generate_questions` chỉ cho `teacher`/`admin` (`aal2`) và lưu ở trạng thái `pending_ai`, `chat_document` giới hạn ngữ cảnh `<= 12.000` ký tự kèm trích dẫn `[Trang X / Slide X]`.
- `admin-actions`: Bắt buộc `profile.role === 'admin'` **và** JWT `aal === 'aal2'` (TOTP MFA), ghi đầy đủ `audit_logs` & `admin_activity_logs`.

---

## 4. Cấu hình Quyền Admin & Bắt buộc TOTP MFA (`aal2`)

1. **Không cho phép tự đăng ký Admin công khai**: Trigger `handle_new_user()` luôn gán `role = 'student'` cho mọi tài khoản đăng ký mới, bỏ qua metadata từ client. Trigger `guard_profile_privilege_columns()` chặn mọi cập nhật cột `role`, `is_suspended`, `mfa_enforced` từ phía client.
2. **Kích hoạt Email Verification & TOTP MFA trên Supabase Dashboard**:
   - Vào **Authentication → Providers → Email**: bật **Confirm email**.
   - Vào **Authentication → Multi-Factor Authentication**: bật **TOTP (App Authenticator)**.
3. **Cấp quyền Admin đầu tiên** (thực hiện trực tiếp trong **Supabase SQL Editor** với quyền `postgres`):
   ```sql
   UPDATE public.profiles
   SET role = 'admin', mfa_enforced = true
   WHERE email = 'admin@yourdomain.edu.vn';
   ```
4. **Quy trình đăng nhập Admin (`aal1 -> aal2`)**:
   - Khi tài khoản có `role = 'admin'` truy cập `/admin` ở mức `aal1`, `AdminRoute` sẽ hiển thị cổng `AdminMfaGate`.
   - Quản trị viên quét mã QR TOTP (nếu chưa thiết lập) và nhập mã 6 số từ ứng dụng Authenticator (Google Authenticator / 1Password / Authy) để nâng phiên lên `aal2`.
   - Mọi chính sách RLS quản trị (`is_admin_mfa()`) và Edge Function `admin-actions` đều từ chối truy cập nếu thiếu `aal2`.

---

## 5. Triển khai Frontend lên Vercel & Security Headers

### Cấu hình trên Vercel
1. Đưa mã nguồn lên GitHub repository và import vào Vercel (Framework Preset: **Vite**).
2. Build Command: `npm run build` | Output Directory: `dist`.
3. Thiết lập Environment Variables trên Vercel:
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_ANON_KEY`
4. Tệp `vercel.json` đã cấu hình sẵn:
   - **SPA Fallback Rewrite**: `/(.*) -> /index.html` hỗ trợ React Router.
   - **Cache Control**: `/assets/(.*)` cache `immutable` 1 năm; `/index.html` `no-cache, no-store, must-revalidate`.
   - **Security Headers**:
     - `Strict-Transport-Security: max-age=63072000; includeSubDomains; preload`
     - `X-Content-Type-Options: nosniff`
     - `X-Frame-Options: DENY`
     - `Referrer-Policy: strict-origin-when-cross-origin`
     - `Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=(), usb=()`
     - `Content-Security-Policy`: Cho phép Google Fonts (`Inter`, `Be Vietnam Pro`), kết nối `https://*.supabase.co` & `wss://*.supabase.co`, `worker-src 'self' blob:`, `media-src 'self' https: blob:` (cho Direct Media URLs), `frame-ancestors 'none'`, `object-src 'none'`.

---

## 6. Quy trình Sao lưu (Backup) & Khôi phục (Recovery)

### 1. Sao lưu Cơ sở dữ liệu PostgreSQL & Point-in-Time Recovery (PITR)
- **Automated Daily Backups & PITR (Khuyến nghị cho Production)**:
  - Trên Supabase Pro/Team, kích hoạt **Point-in-Time Recovery (PITR)** tại **Database → Backups** để khôi phục dữ liệu chính xác theo từng giây trước thời điểm xảy ra sự cố (ví dụ xóa nhầm ngân hàng câu hỏi hoặc sai lệch dữ liệu thi).
- **Logical Backup định kỳ bằng `pg_dump`** (chạy từ máy quản trị hoặc CI bảo mật):
  ```bash
  # Sao lưu schema & dữ liệu public (định dạng custom nén)
  pg_dump "$SUPABASE_DB_URL" \
    --schema=public \
    --format=custom \
    --no-owner \
    --no-privileges \
    --file="econ_study_public_$(date +%Y%m%d_%H%M%S).dump"
  ```
- **Khôi phục từ file dump**:
  ```bash
  # Khôi phục vào cơ sở dữ liệu mục tiêu (kiểm tra kỹ môi trường staging trước)
  pg_restore --dbname="$TARGET_DB_URL" \
    --clean \
    --if-exists \
    --no-owner \
    --no-privileges \
    econ_study_public_YYYYMMDD_HHMMSS.dump
  ```

### 2. Sao lưu & Khôi phục Supabase Storage Buckets
5 bucket riêng tư (`study-materials`, `music`, `ambient-sounds`, `music-covers`, `avatars`) lưu tệp vật lý tách biệt với metadata trong PostgreSQL:
- **Đồng bộ sao lưu đối tượng Storage**: Sử dụng script nội bộ với `SUPABASE_SERVICE_ROLE_KEY` (hoặc công cụ S3-compatible endpoint của Supabase Storage với `rclone` / AWS CLI) để đồng bộ định kỳ 5 buckets sang vùng lưu trữ dự phòng (ví dụ S3/R2 bucket riêng tư).
- **Kiểm tra tính toàn vẹn khôi phục**:
  1. Khôi phục PostgreSQL trước (bảng `study_documents`, `music_tracks`, `ambient_sounds`, `profiles` chứa `storage_path`).
  2. Đồng bộ lại các object vào đúng bucket và đúng `storage_path` tương ứng.
  3. Kiểm tra `supabase/migrations/0005_storage_buckets_policies.sql` đã áp dụng đầy đủ để đảm bảo Signed URLs và phân quyền RLS hoạt động chính xác.

---

## 7. Cài đặt Local & Kiểm thử

```bash
# 1. Cài đặt dependencies
npm install

# 2. Chạy server phát triển
npm run dev

# 3. Kiểm tra kiểu TypeScript (strict mode)
npm run typecheck

# 4. Chạy bộ kiểm thử tự động Vitest
npm test

# 5. Build bản production
npm run build
```
