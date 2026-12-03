begin;

-- The caller can only read their own graph. Return public handles and public
-- profile identifiers, never login IDs or emails; keep raw follow RLS as-is.
create function public.my_reader_connections(direction text, start_at integer default 0)
returns table (reader_id uuid, username text)
language sql stable security definer set search_path = '' as $$
  with me as (
    select id, public_id from public.profiles where id = (select auth.uid())
  ), people as (
    select p.public_id, p.username from me
    join public.reader_follows f on f.reader_id = me.public_id
    join public.profiles p on p.id = f.follower_id
    where direction = 'followers'
    union all
    select p.public_id, p.username from me
    join public.reader_follows f on f.follower_id = me.id
    join public.profiles p on p.public_id = f.reader_id
    where direction = 'following'
  )
  select p.public_id, p.username from people p
  where public.reader_visible(p.public_id)
  order by p.username, p.public_id
  limit 25 offset greatest(coalesce(start_at, 0), 0);
$$;

create function public.my_reader_counts()
returns table (followers bigint, following bigint)
language sql stable security definer set search_path = '' as $$
  select
    (select count(*) from public.reader_follows f
     join public.profiles p on p.id = f.follower_id
     where f.reader_id = me.public_id and public.reader_visible(p.public_id)),
    (select count(*) from public.reader_follows f
     where f.follower_id = me.id and public.reader_visible(f.reader_id))
  from public.profiles me where me.id = (select auth.uid());
$$;

revoke all on function public.my_reader_connections(text, integer), public.my_reader_counts() from public, anon, authenticated;
grant execute on function public.my_reader_connections(text, integer), public.my_reader_counts() to authenticated;

commit;
