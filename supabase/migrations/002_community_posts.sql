begin;
create table public.community_posts (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users (id) on delete cascade,
  username text not null check (username ~ '^[a-z0-9_]{3,24}$'),
  book text not null check (length(btrim(book)) between 1 and 120 and length(book) <= 120),
  author text not null check (length(btrim(author)) between 1 and 100 and length(author) <= 100),
  page integer check (page between 1 and 999999999),
  quote text not null check (length(btrim(quote)) between 1 and 600 and length(quote) <= 600),
  note text not null check (length(btrim(note)) between 1 and 800 and length(note) <= 800),
  created_at timestamptz not null default now()
);
create index community_posts_recent_idx on public.community_posts (created_at desc, id desc);
create index community_posts_owner_idx on public.community_posts (owner_id);
alter table public.community_posts enable row level security;
revoke all on public.community_posts from anon, authenticated;
grant select (id, username, book, author, page, quote, note, created_at)
  on public.community_posts to anon;
grant select, delete on public.community_posts to authenticated;
grant insert (owner_id, username, book, author, page, quote, note)
  on public.community_posts to authenticated;
create policy "Read public posts" on public.community_posts
  for select to anon, authenticated using (true);
create policy "Publish using own profile" on public.community_posts
  for insert to authenticated with check (
    (select auth.uid()) = owner_id and exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid()) and p.username = community_posts.username
    )
  );
create policy "Remove own post" on public.community_posts
  for delete to authenticated using ((select auth.uid()) = owner_id);
commit;
