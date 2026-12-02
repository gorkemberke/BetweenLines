begin;
create table public.reader_follows (
  follower_id uuid not null references public.profiles (id) on delete cascade,
  reader_id uuid not null references public.profiles (public_id) on delete cascade,
  primary key (follower_id, reader_id)
);
create index reader_follows_reader_idx on public.reader_follows (reader_id);
alter table public.reader_follows enable row level security;
revoke all on public.reader_follows from anon, authenticated;
grant select, insert, delete on public.reader_follows to authenticated;
create policy "Read own follows" on public.reader_follows
  for select to authenticated using ((select auth.uid()) = follower_id);
create policy "Follow another reader" on public.reader_follows
  for insert to authenticated with check (
    (select auth.uid()) = follower_id and exists (
      select 1 from public.profiles p where p.id = follower_id and p.public_id <> reader_follows.reader_id
    )
  );
create policy "Remove own follow" on public.reader_follows
  for delete to authenticated using ((select auth.uid()) = follower_id);
create function public.following_feed()
returns setof public.community_posts language sql stable security invoker set search_path = '' as $$
  select p.* from public.community_posts p
  where exists (
    select 1 from public.reader_follows f
    where f.follower_id = (select auth.uid()) and f.reader_id = p.reader_id
  );
$$;
revoke all on function public.following_feed() from public, anon, authenticated;
grant execute on function public.following_feed() to authenticated;
commit;
