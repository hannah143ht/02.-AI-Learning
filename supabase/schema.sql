-- ============================================================================
-- AI Agent Learning Hub - Supabase PostgreSQL Schema & Row Level Security
-- Chạy toàn bộ file này trong Supabase Dashboard -> SQL Editor -> New Query
-- ============================================================================

-- 1. Bảng lưu hồ sơ học viên
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null default 'Học viên AI Agent',
  daily_hours integer not null default 4,
  focus_track text not null default 'Coding Assistant & Workflow Automation',
  updated_at timestamptz not null default now()
);

-- 2. Bảng lưu tiến độ, điểm số, quiz và bài làm theo từng bài học
create table if not exists public.lesson_progress (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  lesson_id text not null,
  status text not null default 'not_started'
    check (status in ('not_started', 'in_progress', 'completed')),
  score integer not null default 0
    check (score >= 0 and score <= 100),
  quiz_answers jsonb not null default '{}'::jsonb,
  lab_checklist jsonb not null default '{}'::jsonb,
  submission_note text not null default '',
  completed_at timestamptz,
  updated_at timestamptz not null default now(),
  constraint lesson_progress_user_lesson_unique unique (user_id, lesson_id)
);

-- Index tối ưu truy vấn theo user và thời gian cập nhật
create index if not exists idx_lesson_progress_user_updated
  on public.lesson_progress (user_id, updated_at desc);

-- 3. Cấp quyền truy cập bảng cho user đã đăng nhập (RLS vẫn kiểm soát từng dòng)
grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on table public.profiles to authenticated;
grant select, insert, update, delete on table public.lesson_progress to authenticated;

-- 4. Bật Row Level Security (RLS) - Bắt buộc để an toàn khi gọi từ GitHub Pages
alter table public.profiles enable row level security;
alter table public.lesson_progress enable row level security;

-- Xóa policy cũ nếu chạy lại script
drop policy if exists "Users can view own profile" on public.profiles;
drop policy if exists "Users can insert own profile" on public.profiles;
drop policy if exists "Users can update own profile" on public.profiles;

drop policy if exists "Users can view own progress" on public.lesson_progress;
drop policy if exists "Users can insert own progress" on public.lesson_progress;
drop policy if exists "Users can update own progress" on public.lesson_progress;
drop policy if exists "Users can delete own progress" on public.lesson_progress;

-- Policies cho profiles
create policy "Users can view own profile"
  on public.profiles for select
  using (auth.uid() = id);

create policy "Users can insert own profile"
  on public.profiles for insert
  with check (auth.uid() = id);

create policy "Users can update own profile"
  on public.profiles for update
  using (auth.uid() = id)
  with check (auth.uid() = id);

-- Policies cho lesson_progress
create policy "Users can view own progress"
  on public.lesson_progress for select
  using (auth.uid() = user_id);

create policy "Users can insert own progress"
  on public.lesson_progress for insert
  with check (auth.uid() = user_id);

create policy "Users can update own progress"
  on public.lesson_progress for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "Users can delete own progress"
  on public.lesson_progress for delete
  using (auth.uid() = user_id);
