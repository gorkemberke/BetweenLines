begin;
create table public.community_replies (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.community_posts (id) on delete cascade,
  owner_id uuid not null references auth.users (id) on delete cascade,
  username text not null check (username ~ '^[a-z0-9_]{3,24}$'),
  body text not null check (length(btrim(body)) between 1 and 400 and length(body) <= 400),
  created_at timestamptz not null default now()
);
create index community_replies_post_idx on public.community_replies (post_id, created_at desc, id desc);
create index community_replies_owner_idx on public.community_replies (owner_id);
alter table public.community_replies enable row level security;
revoke all on public.community_replies from anon, authenticated;
grant select (id, post_id, username, body, created_at) on public.community_replies to anon;
grant select, delete on public.community_replies to authenticated;
grant insert (post_id, owner_id, username, body) on public.community_replies to authenticated;
create policy "Read public replies" on public.community_replies
  for select to anon, authenticated using (true);
create policy "Reply using own profile" on public.community_replies
  for insert to authenticated with check (
    (select auth.uid()) = owner_id and exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid()) and p.username = community_replies.username
    )
  );
create policy "Remove own reply" on public.community_replies
  for delete to authenticated using ((select auth.uid()) = owner_id);
commit;
