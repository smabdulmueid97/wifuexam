-- The revision page by subject and level or year ('' = any).
-- Run before the new website is deployed; the old one keeps working.
-- "done" holds only what the user has had in an exam, whatever the result:
-- { "german": { "": 30, "German A1": 30 } }. The empty key is the whole subject.
create function public.wifu_revision(p_result text, p_page int, p_subject text, p_part text)
returns jsonb
language sql stable security definer set search_path = ''
as $$
  with mine as (
    select s.*, q as question, q.subject, public.wifu_part(q) as part
    from public.wifu_stats s
    join public.wifu_questions q on q.id = s.question_id
    where s.user_id = auth.uid() and q.status = 'live'
  ), chosen as (
    select * from mine
    where (coalesce(p_subject, '') = '' or subject = p_subject)
      and (coalesce(p_part, '') = '' or part = p_part)
  ), page as (
    select * from chosen where last_result = p_result
    order by last_at desc, question_id
    limit 20 offset (greatest(coalesce(p_page, 1), 1) - 1) * 20
  )
  select jsonb_build_object(
    'done', coalesce((select jsonb_object_agg(subject, parts) from (
      select subject, jsonb_object_agg(part, n) as parts from (
        select subject, case when grouping(part) = 1 then '' else part end as part, count(*) as n
        from mine group by grouping sets ((subject), (subject, part))
      ) a group by subject
    ) b), '{}'::jsonb),
    'counts', (select jsonb_build_object(
      'wrong', count(*) filter (where last_result = 'wrong'),
      'correct', count(*) filter (where last_result = 'correct'),
      'skipped', count(*) filter (where last_result = 'skipped')) from chosen),
    'questions', coalesce((select jsonb_agg(jsonb_build_object(
      'id', question_id, 'stem', (question).stem, 'options', (question).options,
      'correct_index', (question).correct_index, 'source', public.wifu_source(question),
      'also_in', public.wifu_also_in(question), 'answer', last_answer,
      'review_note', (question).review_note,
      'explanation', public.wifu_explanation(question),
      'times_correct', correct, 'times_wrong', wrong)
      order by last_at desc, question_id) from page), '[]'::jsonb));
$$;
revoke execute on function public.wifu_revision(text, int, text, text)
  from public, anon, authenticated;
grant execute on function public.wifu_revision(text, int, text, text) to authenticated;
