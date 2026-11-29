-- FOCURA: one private progress record per anonymous/authenticated user.
-- Run this in Supabase Dashboard > SQL Editor > New query.

create table if not exists public.user_progress (
  user_id uuid primary key references auth.users(id) on delete cascade,
  state jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

alter table public.user_progress enable row level security;

drop policy if exists "Users can read their own FOCURA progress" on public.user_progress;
create policy "Users can read their own FOCURA progress"
on public.user_progress for select
to authenticated
using (auth.uid() = user_id);

drop policy if exists "Users can insert their own FOCURA progress" on public.user_progress;
create policy "Users can insert their own FOCURA progress"
on public.user_progress for insert
to authenticated
with check (auth.uid() = user_id);

drop policy if exists "Users can update their own FOCURA progress" on public.user_progress;
create policy "Users can update their own FOCURA progress"
on public.user_progress for update
to authenticated
using (auth.uid() = user_id)
with check (auth.uid() = user_id);
