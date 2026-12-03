begin;

create schema if not exists betweenlines_internal;
revoke all on schema betweenlines_internal from public, anon, authenticated;

alter table public.community_posts
  add column like_count integer not null default 0 check (like_count >= 0);
grant select (like_count) on public.community_posts to anon, authenticated;

create table public.community_post_likes (
  post_id uuid not null references public.community_posts (id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  liked_at timestamptz not null default now(),
  primary key (post_id, user_id)
);
create index community_post_likes_recent_idx on public.community_post_likes (user_id, liked_at desc, post_id desc);
alter table public.community_post_likes enable row level security;
revoke all on public.community_post_likes from public, anon, authenticated;
grant select, delete on public.community_post_likes to authenticated;
grant insert (post_id) on public.community_post_likes to authenticated;

create policy "Read own likes" on public.community_post_likes
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "Like only visible posts" on public.community_post_likes
  for insert to authenticated with check (
    (select auth.uid()) = user_id and exists (
      select 1 from public.community_posts p where p.id = community_post_likes.post_id
    )
  );
create policy "Remove own likes" on public.community_post_likes
  for delete to authenticated using ((select auth.uid()) = user_id);

-- A scoped trigger keeps the public number consistent without exposing liker IDs.
-- Updating the counter is deliberately outside the post's content-edit trigger.
create function betweenlines_internal.adjust_post_likes()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    update public.community_posts set like_count = like_count + 1 where id = new.post_id;
  else
    update public.community_posts set like_count = like_count - 1 where id = old.post_id;
  end if;
  return null;
end;
$$;
revoke all on function betweenlines_internal.adjust_post_likes() from public, anon, authenticated;
create trigger adjust_post_likes
after insert or delete on public.community_post_likes
for each row execute function betweenlines_internal.adjust_post_likes();

commit;
