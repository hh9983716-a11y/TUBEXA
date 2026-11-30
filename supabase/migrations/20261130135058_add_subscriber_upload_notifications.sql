create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  recipient_id uuid not null references auth.users(id) on delete cascade,
  actor_id uuid references auth.users(id) on delete set null,
  video_id uuid references public.videos(id) on delete cascade,
  type text not null default 'new_video' check (type in ('new_video')),
  message text not null,
  is_read boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists notifications_recipient_created_idx
  on public.notifications (recipient_id, created_at desc);

alter table public.notifications enable row level security;
grant select, update on public.notifications to authenticated;

drop policy if exists tubexa_notifications_select_own on public.notifications;
create policy tubexa_notifications_select_own
  on public.notifications for select to authenticated
  using ((select auth.uid()) = recipient_id);

drop policy if exists tubexa_notifications_update_own on public.notifications;
create policy tubexa_notifications_update_own
  on public.notifications for update to authenticated
  using ((select auth.uid()) = recipient_id)
  with check ((select auth.uid()) = recipient_id);

create or replace function private.notify_subscribers_on_video_upload()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.notifications (recipient_id, actor_id, video_id, type, message)
  select s.subscriber_id, new.owner_id, new.id, 'new_video',
         'A channel you subscribe to uploaded: ' || new.title
  from public.subscribers s
  where s.channel_id = new.owner_id
    and s.subscriber_id <> new.owner_id;
  return new;
end;
$$;

revoke all on function private.notify_subscribers_on_video_upload() from public, anon, authenticated;

drop trigger if exists tubexa_notify_subscribers_after_video_upload on public.videos;
create trigger tubexa_notify_subscribers_after_video_upload
after insert on public.videos
for each row execute function private.notify_subscribers_on_video_upload();
