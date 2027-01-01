-- The same numbers again, three times as fast on the real database: calling wifu_part() for
-- each of the 25,000 questions took most of the time, so its rule is written out here.
-- Keep the "part" line the same as in wifu_part().
create or replace function public.wifu_parts()
returns jsonb
language sql stable security definer set search_path = ''
as $$
  with seen as materialized (
    select s.qkey collate "C" as qkey from public.wifu_seen(auth.uid()) s
  ), live as materialized (
    select q.subject,
      case when q.subject in ('chinese', 'german') then q.exam_name
           else coalesce(q.year::text, 'none') end as part,
      q.qkey collate "C" as qkey
    from public.wifu_questions q where q.status = 'live'
    group by 1, 2, 3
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
