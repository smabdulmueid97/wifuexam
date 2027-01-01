-- The same numbers as before in less than half the time. Every visit to the start page and
-- the settings page runs this. It can be run before or after the new website is deployed.
--
-- Comparing keys byte by byte ("C") is much cheaper than by the rules of a language, and
-- removing copies once is cheaper than count(distinct) for every group.
create or replace function public.wifu_parts()
returns jsonb
language sql stable security definer set search_path = ''
as $$
  with seen as materialized (
    select s.qkey collate "C" as qkey from public.wifu_seen(auth.uid()) s
  ), live as materialized (
    select distinct q.subject, public.wifu_part(q) as part, q.qkey collate "C" as qkey
    from public.wifu_questions q where q.status = 'live'
  ), tagged as (
    select l.subject, l.part, l.qkey, s.qkey is null as unseen
    from live l left join seen s on s.qkey = l.qkey
  ), counts as (
    select subject, part, count(*) filter (where unseen) as n from tagged group by 1, 2
    union all
    -- A question can be in several parts, but counts once for the whole subject.
    select subject, '', count(*) filter (where unseen)
    from (select distinct subject, qkey, unseen from tagged) t group by 1
  )
  select coalesce(jsonb_object_agg(subject, parts), '{}'::jsonb) from (
    select subject, jsonb_object_agg(part, n) as parts from counts group by subject
  ) c;
$$;
