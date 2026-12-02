begin;
create table public.reader_notifications (
  id uuid primary key default gen_random_uuid(),
  recipient_id uuid not null references auth.users (id) on delete cascade,
  actor_reader_id uuid not null references public.profiles (public_id) on delete cascade,
  actor_name text not null,
  kind text not null check (kind in ('follow', 'reply')),
  post_id uuid references public.community_posts (id) on delete cascade,
  reply_id uuid references public.community_replies (id) on delete cascade,
  created_at timestamptz not null default now(),
  read_at timestamptz
);
create index reader_notifications_recent_idx on public.reader_notifications (recipient_id, created_at desc, id desc);
create unique index reader_notifications_follow_once on public.reader_notifications (recipient_id, actor_reader_id) where kind = 'follow';
alter table public.reader_notifications enable row level security;
revoke all on public.reader_notifications from anon, authenticated;
grant select, update (read_at) on public.reader_notifications to authenticated;
create policy "Read own notifications" on public.reader_notifications for select to authenticated
  using ((select auth.uid()) = recipient_id);
create policy "Update own notification read state" on public.reader_notifications for update to authenticated
  using ((select auth.uid()) = recipient_id) with check ((select auth.uid()) = recipient_id);

create function public.create_reader_notification()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_table_name = 'community_replies' then
    insert into public.reader_notifications (recipient_id, actor_reader_id, actor_name, kind, post_id, reply_id)
    select post.owner_id, actor.public_id, actor.username, 'reply', new.post_id, new.id
    from public.community_posts post
    join public.profiles actor on actor.id = new.owner_id
    where post.id = new.post_id and post.owner_id <> new.owner_id;
  elsif tg_table_name = 'reader_follows' then
    insert into public.reader_notifications (recipient_id, actor_reader_id, actor_name, kind)
    select recipient.id, actor.public_id, actor.username, 'follow'
    from public.profiles recipient
    join public.profiles actor on actor.id = new.follower_id
    where recipient.public_id = new.reader_id and recipient.id <> actor.id
    on conflict do nothing;
  end if;
  return new;
end;
$$;
revoke all on function public.create_reader_notification() from public, anon, authenticated;
create trigger notify_on_community_reply after insert on public.community_replies
  for each row execute function public.create_reader_notification();
create trigger notify_on_reader_follow after insert on public.reader_follows
  for each row execute function public.create_reader_notification();
commit;
