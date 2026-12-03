begin;

-- The caller's normal post/reply policies still apply, including reader blocks.
-- Count no more than one feed page per request, and return no hidden post IDs.
create function public.community_reply_counts(post_ids uuid[])
returns table (post_id uuid, reply_count bigint)
language sql stable security invoker set search_path = '' as $$
  select p.id, count(r.post_id)
  from public.community_posts p
  left join public.community_replies r on r.post_id = p.id
  where p.id = any(post_ids[1:20])
  group by p.id;
$$;

revoke all on function public.community_reply_counts(uuid[]) from public, anon, authenticated;
grant execute on function public.community_reply_counts(uuid[]) to anon, authenticated;

commit;
