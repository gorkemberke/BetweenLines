begin;
alter table public.profiles
  add column bio text not null default '' check (char_length(bio) <= 160),
  add column favorite_genre text not null default '' check (char_length(favorite_genre) <= 40);
grant insert (bio, favorite_genre), update (bio, favorite_genre) on public.profiles to authenticated;

-- A public card exposes only fields the reader can intentionally publish.
-- Raw profile reads and the private follower graph retain their prior rules.
create function public.get_reader_card(reader uuid)
returns table (username text, bio text, favorite_genre text)
language sql stable security definer set search_path = '' as $$
  select p.username, p.bio, p.favorite_genre
  from public.profiles p
  where p.public_id = reader and public.reader_visible(p.public_id);
$$;
revoke all on function public.get_reader_card(uuid) from public, anon, authenticated;
grant execute on function public.get_reader_card(uuid) to anon, authenticated;
commit;
