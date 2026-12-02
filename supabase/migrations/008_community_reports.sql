begin;
create table public.community_reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null references auth.users (id) on delete cascade,
  post_id uuid references public.community_posts (id) on delete cascade,
  reply_id uuid references public.community_replies (id) on delete cascade,
  reason text not null check (reason in ('spam', 'harassment', 'hate', 'other')),
  created_at timestamptz not null default now(),
  reviewed_at timestamptz,
  check (num_nonnulls(post_id, reply_id) = 1)
);
create unique index community_reports_one_post on public.community_reports (post_id, reporter_id) where post_id is not null;
create unique index community_reports_one_reply on public.community_reports (reply_id, reporter_id) where reply_id is not null;
create index community_reports_reporter_idx on public.community_reports (reporter_id);
alter table public.community_reports enable row level security;
revoke all on public.community_reports from anon, authenticated;
grant insert (reporter_id, post_id, reply_id, reason) on public.community_reports to authenticated;
create policy "Submit report for other reader content" on public.community_reports
  for insert to authenticated with check (
    (select auth.uid()) = reporter_id and (
      exists (select 1 from public.community_posts p where p.id = community_reports.post_id and p.owner_id <> reporter_id)
      or exists (select 1 from public.community_replies r where r.id = community_reports.reply_id and r.owner_id <> reporter_id)
    )
  );
commit;
