begin;
alter table public.profiles add column public_id uuid not null default gen_random_uuid() unique;
revoke insert, update on public.profiles from authenticated;
grant insert (id, username), update (id, username) on public.profiles to authenticated;

alter table public.community_posts add column reader_id uuid;
alter table public.community_replies add column reader_id uuid;
update public.community_posts c set reader_id = p.public_id from public.profiles p where p.id = c.owner_id;
update public.community_replies c set reader_id = p.public_id from public.profiles p where p.id = c.owner_id;
create index community_posts_reader_idx on public.community_posts (reader_id, created_at desc, id desc);
grant select (reader_id) on public.community_posts, public.community_replies to anon;

create function public.assign_public_reader_id()
returns trigger language plpgsql set search_path = '' as $$
begin
  select p.public_id into new.reader_id from public.profiles p where p.id = new.owner_id;
  return new;
end;
$$;
revoke all on function public.assign_public_reader_id() from public, anon, authenticated;
create trigger assign_public_reader_id before insert on public.community_posts
  for each row execute function public.assign_public_reader_id();
create trigger assign_public_reader_id before insert on public.community_replies
  for each row execute function public.assign_public_reader_id();

create function public.get_public_reader(reader uuid)
returns text language sql stable security definer set search_path = '' as $$
  select p.username from public.profiles p where p.public_id = reader;
$$;
revoke all on function public.get_public_reader(uuid) from public, anon, authenticated;
grant execute on function public.get_public_reader(uuid) to anon, authenticated;
commit;
