create table if not exists public.watch_history (
  id uuid primary key default gen_random_uuid(),
  viewer_id uuid not null references auth.users(id) on delete cascade,
  video_id uuid not null references public.videos(id) on delete cascade,
  created_at timestamptz not null default now()
);

create index if not exists watch_history_viewer_created_idx
  on public.watch_history (viewer_id, created_at desc);

alter table public.watch_history enable row level security;
grant select, insert on public.watch_history to authenticated;

drop policy if exists tubexa_watch_history_select_own on public.watch_history;
create policy tubexa_watch_history_select_own
  on public.watch_history for select to authenticated
  using ((select auth.uid()) = viewer_id);

drop policy if exists tubexa_watch_history_insert_own on public.watch_history;
create policy tubexa_watch_history_insert_own
  on public.watch_history for insert to authenticated
  with check ((select auth.uid()) = viewer_id);
