-- Company / position / year filters, no needless repeats, wrong questions that come back,
-- and the revision page. Only wifu_* objects are touched.

-- The same question often appears in several papers. Copies share a key: same wording
-- (ignoring case, spaces and end punctuation) and same right answer.
alter table public.wifu_questions add column qkey text not null generated always as (
  md5(lower(regexp_replace(
    stem || '|' || coalesce(options[correct_index + 1], id::text),
    '[[:space:]?.:;,।–—_-]+', '', 'g')))
) stored;
create index wifu_questions_qkey_idx on public.wifu_questions (qkey);

alter table public.wifu_attempts
  drop constraint wifu_attempts_marks_check,
  add constraint wifu_attempts_marks_check check (marks between 1 and 100),
  add column pool text not null default 'mix' check (pool in ('mix', 'new', 'wrong')),
  add column organisation text not null default '',
  add column exam_name text not null default '',
  add column year smallint,
  -- How many right answers it takes before a missed question stops coming back.
  add column repeat_wrong smallint not null default 0 check (repeat_wrong between 0 and 5);

-- What each user has done with each question. Read only through the functions below.
create table public.wifu_stats (
  user_id uuid not null references auth.users (id) on delete cascade,
  qkey text not null,
  -- The copy seen most recently, which last_answer refers to.
  question_id uuid not null references public.wifu_questions (id) on delete cascade,
  correct int not null default 0,
  wrong int not null default 0,
  last_result text not null check (last_result in ('correct', 'wrong', 'skipped')),
  last_answer smallint,
  repeats_left smallint not null default 0,
  last_at timestamptz not null default now(),
  primary key (user_id, qkey)
);
create index wifu_stats_question_idx on public.wifu_stats (question_id);
alter table public.wifu_stats enable row level security;
revoke all on public.wifu_stats from public, anon, authenticated;

-- Internal: adds one submitted exam to the user's stats.
create function public.wifu_record_stats(p_attempt uuid)
returns void
language sql security definer set search_path = ''
as $$
  insert into public.wifu_stats as s (user_id, qkey, question_id, correct, wrong,
    last_result, last_answer, repeats_left, last_at)
  select distinct on (q.qkey) a.user_id, q.qkey, q.id,
    (r.result = 'correct')::int, (r.result = 'wrong')::int,
    r.result, r.answer,
    case when r.result = 'wrong' then a.repeat_wrong else 0 end, a.submitted_at
  from public.wifu_attempts a
  join public.wifu_questions q on q.id = any (a.question_ids)
  cross join lateral (select (a.answers ->> q.id::text)::smallint as answer) x
  cross join lateral (select x.answer, case
    when x.answer is null then 'skipped'
    when x.answer = q.correct_index then 'correct' else 'wrong' end as result) r
  where a.id = p_attempt and a.submitted_at is not null
  order by q.qkey, q.id
  on conflict (user_id, qkey) do update set
    correct = s.correct + excluded.correct,
    wrong = s.wrong + excluded.wrong,
    last_at = excluded.last_at,
    -- Skipping a question does not change what is known about it.
    question_id = case when excluded.last_result = 'skipped' then s.question_id else excluded.question_id end,
    last_result = case when excluded.last_result = 'skipped' then s.last_result else excluded.last_result end,
    last_answer = case when excluded.last_result = 'skipped' then s.last_answer else excluded.last_answer end,
    repeats_left = case excluded.last_result
      when 'wrong' then excluded.repeats_left
      when 'correct' then greatest(s.repeats_left - 1, 0)
      else s.repeats_left end;
$$;

-- Exams already taken count too.
do $$
declare v uuid;
begin
  for v in select id from public.wifu_attempts where submitted_at is not null order by submitted_at loop
    perform public.wifu_record_stats(v);
  end loop;
end $$;

-- Every company / position / year with the user's own numbers, for the pickers.
create function public.wifu_filters()
returns jsonb
language sql stable security definer set search_path = ''
as $$
  select coalesce(jsonb_agg(to_jsonb(f) order by f.organisation, f.exam_name, f.year), '[]'::jsonb)
  from (
    select q.exam_type, q.organisation, q.exam_name, q.year,
      count(distinct q.qkey) as mix,
      count(distinct q.qkey) filter (where s.qkey is null) as new,
      count(distinct q.qkey) filter (where s.last_result = 'wrong') as wrong
    from public.wifu_questions q
    left join public.wifu_stats s on s.qkey = q.qkey and s.user_id = auth.uid()
    where q.status = 'live'
    group by 1, 2, 3, 4
  ) f;
$$;

-- p_pool: 'mix' (everything), 'new' (never seen) or 'wrong' (last answered wrong).
-- Empty company / position / year means any. If fewer questions match, the exam is shorter.
create function public.wifu_start_exam(p_type text, p_marks int, p_negative numeric,
  p_pool text, p_repeat int, p_organisation text, p_exam_name text, p_year int)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_ids uuid[];
  v_id uuid;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if p_type is null or p_type not in ('all', 'bcs', 'other')
     or p_marks is null or p_marks not between 1 and 100
     or p_negative is null or p_negative not in (0, 0.25, 0.50, 0.75)
     or p_pool is null or p_pool not in ('mix', 'new', 'wrong')
     or p_repeat is null or p_repeat not between 0 and 5 then
    raise exception 'invalid_exam' using errcode = '22023';
  end if;

  with one_copy as (
    select distinct on (q.qkey) q.id, s.qkey is null as is_new, s.last_at,
      coalesce(s.repeats_left, 0) > 0 as due
    from public.wifu_questions q
    left join public.wifu_stats s on s.qkey = q.qkey and s.user_id = v_uid
    where q.status = 'live'
      and (p_type = 'all' or q.exam_type = p_type)
      and (coalesce(p_organisation, '') = '' or q.organisation = p_organisation)
      and (coalesce(p_exam_name, '') = '' or q.exam_name = p_exam_name)
      and (p_year is null or q.year = p_year)
      and (p_pool = 'mix' or (p_pool = 'new' and s.qkey is null)
        or (p_pool = 'wrong' and s.last_result = 'wrong'))
    order by q.qkey, random()
  ), ranked as (
    select *, row_number() over (partition by due order by random()) as n from one_copy
  ), picked as (
    -- Questions due to come back fill up to half the paper, then unseen ones, then the
    -- rest of the due ones, then those seen longest ago.
    select id from ranked
    order by case when due and n <= (p_marks + 1) / 2 then 0 when is_new then 1
                  when due then 2 else 3 end, last_at nulls first, random()
    limit p_marks
  )
  select array_agg(id order by random()) into v_ids from picked;
  if v_ids is null then
    raise exception 'not_enough_questions' using errcode = 'P0002';
  end if;

  insert into public.wifu_attempts (user_id, exam_type, marks, negative_mark, question_ids,
    pool, organisation, exam_name, year, repeat_wrong)
  values (v_uid, p_type, cardinality(v_ids), p_negative, v_ids,
    p_pool, coalesce(p_organisation, ''), coalesce(p_exam_name, ''), p_year, p_repeat)
  returning id into v_id;
  return v_id;
end;
$$;

-- Internal: "Company · Position · Year".
create function public.wifu_source(q public.wifu_questions)
returns text
language sql stable set search_path = ''
as $$ select concat_ws(' · ', nullif(q.organisation, ''), nullif(q.exam_name, ''), q.year); $$;

-- Internal: the other papers that asked the same question.
create function public.wifu_also_in(q public.wifu_questions)
returns jsonb
language sql stable set search_path = ''
as $$
  select coalesce(jsonb_agg(distinct public.wifu_source(o)), '[]'::jsonb)
  from public.wifu_questions o
  where o.qkey = q.qkey and o.id <> q.id and o.status = 'live'
    and public.wifu_source(o) <> public.wifu_source(q);
$$;

create or replace function public.wifu_get_exam(p_id uuid)
returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  v public.wifu_attempts%rowtype;
begin
  select * into v from public.wifu_attempts where id = p_id and user_id = auth.uid();
  if not found then
    raise exception 'exam_not_found' using errcode = 'P0002';
  end if;
  return jsonb_build_object(
    'id', v.id, 'exam_type', v.exam_type, 'marks', v.marks, 'answers', v.answers,
    'correct', v.correct, 'wrong', v.wrong,
    'negative_mark', v.negative_mark, 'score', v.score,
    'pool', v.pool, 'organisation', v.organisation, 'exam_name', v.exam_name, 'year', v.year,
    'repeat_wrong', v.repeat_wrong,
    'started_at', v.started_at, 'submitted_at', v.submitted_at,
    'questions', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', q.id, 'stem', q.stem, 'options', q.options,
        'source', public.wifu_source(q), 'also_in', public.wifu_also_in(q),
        'correct_index', case when v.submitted_at is not null then q.correct_index end)
        order by t.ord)
      from unnest(v.question_ids) with ordinality as t(qid, ord)
      join public.wifu_questions q on q.id = t.qid), '[]'::jsonb));
end;
$$;

create or replace function public.wifu_submit_exam(p_id uuid, p_answers jsonb)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v public.wifu_attempts%rowtype;
  v_answers jsonb;
  v_correct int;
  v_wrong int;
begin
  select * into v from public.wifu_attempts where id = p_id and user_id = auth.uid() for update;
  if not found then
    raise exception 'exam_not_found' using errcode = 'P0002';
  end if;
  if v.submitted_at is not null then
    return;
  end if;
  if p_answers is null or jsonb_typeof(p_answers) <> 'object' then
    raise exception 'invalid_answers' using errcode = '22023';
  end if;

  select coalesce(jsonb_object_agg(q.id, p_answers -> q.id::text), '{}'::jsonb),
         count(*) filter (where p_answers ->> q.id::text = q.correct_index::text),
         count(*) filter (where p_answers ->> q.id::text is distinct from q.correct_index::text)
    into v_answers, v_correct, v_wrong
  from public.wifu_questions q
  where q.id = any (v.question_ids)
    and p_answers ->> q.id::text in ('0', '1', '2', '3');

  update public.wifu_attempts set
    answers = v_answers, correct = v_correct, wrong = v_wrong,
    score = v_correct - v_wrong * v.negative_mark,
    submitted_at = now()
  where id = v.id;
  perform public.wifu_record_stats(v.id);
end;
$$;

-- The revision page: the user's own questions by last result, 20 per page, newest first.
create function public.wifu_revision(p_result text, p_organisation text, p_exam_name text,
  p_year int, p_page int)
returns jsonb
language sql stable security definer set search_path = ''
as $$
  with mine as (
    select s.*, q as question
    from public.wifu_stats s
    join public.wifu_questions q on q.id = s.question_id
    where s.user_id = auth.uid() and q.status = 'live'
      and (coalesce(p_organisation, '') = '' or q.organisation = p_organisation)
      and (coalesce(p_exam_name, '') = '' or q.exam_name = p_exam_name)
      and (p_year is null or q.year = p_year)
  ), page as (
    select * from mine where last_result = p_result
    order by last_at desc, question_id
    limit 20 offset (greatest(coalesce(p_page, 1), 1) - 1) * 20
  )
  select jsonb_build_object(
    'counts', (select jsonb_build_object(
      'wrong', count(*) filter (where last_result = 'wrong'),
      'correct', count(*) filter (where last_result = 'correct'),
      'skipped', count(*) filter (where last_result = 'skipped')) from mine),
    'questions', coalesce((select jsonb_agg(jsonb_build_object(
      'id', question_id, 'stem', (question).stem, 'options', (question).options,
      'correct_index', (question).correct_index, 'source', public.wifu_source(question),
      'also_in', public.wifu_also_in(question), 'answer', last_answer,
      'times_correct', correct, 'times_wrong', wrong, 'repeats_left', repeats_left)
      order by last_at desc, question_id) from page), '[]'::jsonb));
$$;

revoke execute on function public.wifu_record_stats(uuid), public.wifu_filters(),
  public.wifu_start_exam(text, int, numeric, text, int, text, text, int),
  public.wifu_source(public.wifu_questions), public.wifu_also_in(public.wifu_questions),
  public.wifu_revision(text, text, text, int, int)
  from public, anon, authenticated;
grant execute on function public.wifu_filters(),
  public.wifu_start_exam(text, int, numeric, text, int, text, text, int),
  public.wifu_revision(text, text, text, int, int)
  to authenticated;
