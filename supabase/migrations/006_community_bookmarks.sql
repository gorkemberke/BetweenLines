begin;
create table public.community_bookmarks (
  reader_id uuid not null references auth.users (id) on delete cascade,
  post_id uuid not null references public.community_posts (id) on delete cascade,
  primary key (reader_id, post_id)
);
create index community_bookmarks_post_idx on public.community_bookmarks (post_id);
alter table public.community_bookmarks enable row level security;
revoke all on public.community_bookmarks from anon, authenticated;
grant select, insert, delete on public.community_bookmarks to authenticated;
create policy "Read own bookmarks" on public.community_bookmarks
  for select to authenticated using ((select auth.uid()) = reader_id);
create policy "Create own bookmark" on public.community_bookmarks
  for insert to authenticated with check ((select auth.uid()) = reader_id);
create policy "Delete own bookmark" on public.community_bookmarks
  for delete to authenticated using ((select auth.uid()) = reader_id);
create function public.saved_community_feed()
returns setof public.community_posts language sql stable security invoker set search_path = '' as $$
  select p.* from public.community_posts p
  where exists (
    select 1 from public.community_bookmarks b
    where b.reader_id = (select auth.uid()) and b.post_id = p.id
  );
$$;
revoke all on function public.saved_community_feed() from public, anon, authenticated;
grant execute on function public.saved_community_feed() to authenticated;
commit;
