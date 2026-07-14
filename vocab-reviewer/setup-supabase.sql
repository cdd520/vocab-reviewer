-- ============================================================
-- 词汇复习 - Supabase 数据库建表脚本
-- 在 Supabase → SQL Editor 里执行以下全部内容
-- ============================================================

-- 1. 启用 uuid 扩展
create extension if not exists "uuid-ossp";

-- 2. 用户词条表
create table if not exists vocab_items (
  id text primary key,
  user_id text not null default auth.uid()::text,
  type text not null check (type in ('word', 'sentence')),
  date date not null,
  english text not null,
  chinese text not null,
  note text default '',
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

-- 3. 复习记录表
create table if not exists review_log (
  id uuid primary key default uuid_generate_v4(),
  user_id text not null default auth.uid()::text,
  item_id text not null,
  review_date date not null,
  reviewed_at timestamptz default now(),
  unique (item_id, review_date)
);

-- 4. 用户设置表
create table if not exists user_settings (
  user_id text primary key default auth.uid()::text,
  settings jsonb default '{}'::jsonb,
  updated_at timestamptz default now()
);

-- 5. 启用行级安全（RLS）
alter table vocab_items enable row level security;
alter table review_log enable row level security;
alter table user_settings enable row level security;

-- 6. RLS 策略（用户只能访问自己的数据）
drop policy if exists "Users can view own vocab" on vocab_items;
create policy "Users can view own vocab"
  on vocab_items for select using (auth.uid()::text = user_id);

drop policy if exists "Users can insert own vocab" on vocab_items;
create policy "Users can insert own vocab"
  on vocab_items for insert with check (auth.uid()::text = user_id);

drop policy if exists "Users can update own vocab" on vocab_items;
create policy "Users can update own vocab"
  on vocab_items for update using (auth.uid()::text = user_id);

drop policy if exists "Users can delete own vocab" on vocab_items;
create policy "Users can delete own vocab"
  on vocab_items for delete using (auth.uid()::text = user_id);

drop policy if exists "Users can view own review log" on review_log;
create policy "Users can view own review log"
  on review_log for select using (auth.uid()::text = user_id);

drop policy if exists "Users can insert own review log" on review_log;
create policy "Users can insert own review log"
  on review_log for insert with check (auth.uid()::text = user_id);

drop policy if exists "Users can delete own review log" on review_log;
create policy "Users can delete own review log"
  on review_log for delete using (auth.uid()::text = user_id);

drop policy if exists "Users can view own settings" on user_settings;
create policy "Users can view own settings"
  on user_settings for select using (auth.uid()::text = user_id);

drop policy if exists "Users can update own settings" on user_settings;
create policy "Users can update own settings"
  on user_settings for update using (auth.uid()::text = user_id);

drop policy if exists "Users can insert own settings" on user_settings;
create policy "Users can insert own settings"
  on user_settings for insert with check (auth.uid()::text = user_id);
