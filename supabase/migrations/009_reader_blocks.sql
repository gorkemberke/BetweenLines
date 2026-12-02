begin;
create table public.reader_blocks (
  blocker_id uuid not null references public.profiles (id) on delete cascade,
  reader_id uuid not null references public.profiles (public_id) on delete cascade,
  primary key (blocker_id, reader_id)
);
create index reader_blocks_reader_idx on public.reader_blocks (reader_id);
alter table public.reader_blocks enable row level security;
revoke all on public.reader_blocks from anon, authenticated;
grant select, insert, delete on public.reader_blocks to authenticated;
create policy "Read own blocks" on public.reader_blocks for select to authenticated
  using ((select auth.uid()) = blocker_id);
create policy "Block another reader" on public.reader_blocks for insert to authenticated
  with check ((select auth.uid()) = blocker_id and exists (
    select 1 from public.profiles p where p.id = blocker_id and p.public_id <> reader_blocks.reader_id
  ));
create policy "Remove own blocks" on public.reader_blocks for delete to authenticated
  using ((select auth.uid()) = blocker_id);

create function public.reader_visible(other_reader uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select not exists (
    select 1 from public.reader_blocks b
    join public.profiles me on me.id = (select auth.uid())
    join public.profiles blocker on blocker.id = b.blocker_id
    where (b.blocker_id = me.id and b.reader_id = other_reader)
       or (b.reader_id = me.public_id and blocker.public_id = other_reader)
  );
$$;
revoke all on function public.reader_visible(uuid) from public, anon, authenticated;
grant execute on function public.reader_visible(uuid) to authenticated;

create function public.blocked_readers()
returns table (reader_id uuid, username text)
language sql stable security definer set search_path = '' as $$
  select p.public_id, p.username from public.reader_blocks b
  join public.profiles p on p.public_id = b.reader_id
  where b.blocker_id = (select auth.uid()) order by p.username;
$$;
revoke all on function public.blocked_readers() from public, anon, authenticated;
grant execute on function public.blocked_readers() to authenticated;

create function public.remove_follows_on_block()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  delete from public.reader_follows f
  using public.profiles blocker, public.profiles blocked
  where blocker.id = new.blocker_id and blocked.public_id = new.reader_id
    and ((f.follower_id = blocker.id and f.reader_id = blocked.public_id)
      or (f.follower_id = blocked.id and f.reader_id = blocker.public_id));
  return new;
end;
$$;
revoke all on function public.remove_follows_on_block() from public, anon, authenticated;
create trigger remove_follows_on_block after insert on public.reader_blocks
  for each row execute function public.remove_follows_on_block();

create policy "Hide blocked posts" on public.community_posts as restrictive
  for select to authenticated using (public.reader_visible(reader_id));
create policy "Hide blocked replies" on public.community_replies as restrictive
  for select to authenticated using (public.reader_visible(reader_id) and exists (
    select 1 from public.community_posts p where p.id = community_replies.post_id
  ));
create policy "Reply only to visible posts" on public.community_replies as restrictive
  for insert to authenticated with check (exists (
    select 1 from public.community_posts p where p.id = community_replies.post_id
  ));
create policy "Follow only visible readers" on public.reader_follows as restrictive
  for insert to authenticated with check (public.reader_visible(reader_id));
create policy "Hide blocked notifications" on public.reader_notifications as restrictive
  for select to authenticated using (public.reader_visible(actor_reader_id));
commit;
