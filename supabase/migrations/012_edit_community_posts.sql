begin;

alter table public.community_posts add column edited_at timestamptz;
grant select (edited_at) on public.community_posts to anon;
grant update (book, author, page, quote, note) on public.community_posts to authenticated;
create policy "Edit own community post" on public.community_posts
  for update to authenticated
  using ((select auth.uid()) = owner_id)
  with check ((select auth.uid()) = owner_id);

create function public.set_community_post_edited_at()
returns trigger language plpgsql set search_path = '' as $$
begin
  if (new.book, new.author, new.page, new.quote, new.note)
    is distinct from (old.book, old.author, old.page, old.quote, old.note) then
    new.edited_at := clock_timestamp();
  end if;
  return new;
end;
$$;
revoke all on function public.set_community_post_edited_at() from public, anon, authenticated;
create trigger set_community_post_edited_at
before update of book, author, page, quote, note on public.community_posts
for each row execute function public.set_community_post_edited_at();

commit;
