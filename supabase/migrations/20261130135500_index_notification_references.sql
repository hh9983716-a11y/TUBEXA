create index if not exists notifications_actor_id_idx
  on public.notifications (actor_id);

create index if not exists notifications_video_id_idx
  on public.notifications (video_id);

create index if not exists watch_history_video_id_idx
  on public.watch_history (video_id);
