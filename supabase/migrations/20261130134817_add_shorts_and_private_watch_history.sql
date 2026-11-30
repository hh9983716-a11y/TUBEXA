alter table public.videos
  add column if not exists is_short boolean not null default false;

create index if not exists video_views_viewer_created_idx
  on public.video_views (viewer_id, created_at desc);

drop policy if exists tubexa_video_views_select_own on public.video_views;
create policy tubexa_video_views_select_own
  on public.video_views
  for select
  to authenticated
  using ((select auth.uid()) = viewer_id);
