-- Exams are chosen by subject, never repeat a question, and can be retaken.
-- Run before the new website is deployed; the old one keeps working.

alter table public.wifu_questions
  alter column exam_type set default 'other',
  add column subject text not null default 'gk' check (subject in
    ('it', 'engineering', 'english', 'bangla', 'math', 'iq', 'science', 'gk', 'chinese', 'german'));
create index wifu_questions_subject_idx on public.wifu_questions (status, subject);

-- 'all' means every subject except the two languages.
alter table public.wifu_attempts
  alter column exam_type set default 'all',
  add column subject text not null default 'all' check (subject in
    ('all', 'it', 'engineering', 'english', 'bangla', 'math', 'iq', 'science', 'gk', 'chinese', 'german'));

-- Internal: every question the user has had in an exam, finished or not.
create function public.wifu_seen(p_user uuid)
returns table (qkey text)
language sql stable security definer set search_path = ''
as $$
  select distinct q.qkey
  from public.wifu_attempts a
  cross join lateral unnest(a.question_ids) as t(id)
  join public.wifu_questions q on q.id = t.id
  where a.user_id = p_user;
$$;

-- Questions per subject that the user has not had yet: { "it": 120, ... }. Visitors get all.
create function public.wifu_subjects()
returns jsonb
language sql stable security definer set search_path = ''
as $$
  select coalesce(jsonb_object_agg(subject, n), '{}'::jsonb) from (
    select q.subject, count(distinct q.qkey) as n
    from public.wifu_questions q
    left join public.wifu_seen(auth.uid()) s on s.qkey = q.qkey
    where q.status = 'live' and s.qkey is null
    group by q.subject
  ) c;
$$;

-- One question = one mark. If fewer unseen questions are left, the exam is shorter.
create function public.wifu_start_exam(p_subject text, p_marks int, p_negative numeric)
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
  if p_subject is null or p_subject not in ('all', 'it', 'engineering', 'english', 'bangla',
       'math', 'iq', 'science', 'gk', 'chinese', 'german')
     or p_marks is null or p_marks not between 1 and 100
     or p_negative is null or p_negative not in (0, 0.25, 0.50, 0.75) then
    raise exception 'invalid_exam' using errcode = '22023';
  end if;
  -- Two exams started at the same moment must not share questions.
  perform pg_advisory_xact_lock(hashtextextended('wifu_start:' || v_uid, 0));

  with one_copy as (
    select distinct on (q.qkey) q.id,
      -- Languages go from the easiest level up: "German A1" before "German A2".
      case when q.subject in ('chinese', 'german') then q.exam_name else '' end as level
    from public.wifu_questions q
    where q.status = 'live'
      and (q.subject = p_subject
        or (p_subject = 'all' and q.subject not in ('chinese', 'german')))
      and q.qkey not in (select s.qkey from public.wifu_seen(v_uid) s)
    order by q.qkey, random()
  ), picked as (
    select id from one_copy order by level, random() limit p_marks
  )
  select array_agg(id order by random()) into v_ids from picked;
  if v_ids is null then
    raise exception 'not_enough_questions' using errcode = 'P0002';
  end if;

  insert into public.wifu_attempts (user_id, subject, marks, negative_mark, question_ids)
  values (v_uid, p_subject, cardinality(v_ids), p_negative, v_ids)
  returning id into v_id;
  return v_id;
end;
$$;

-- The same questions again, in a new order, as a new exam.
create function public.wifu_retake_exam(p_id uuid)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v public.wifu_attempts%rowtype;
  v_ids uuid[];
  v_id uuid;
begin
  select * into v from public.wifu_attempts
  where id = p_id and user_id = auth.uid() and submitted_at is not null;
  if not found then
    raise exception 'exam_not_found' using errcode = 'P0002';
  end if;
  select array_agg(id order by random()) into v_ids
  from public.wifu_questions where id = any (v.question_ids) and status = 'live';
  if v_ids is null then
    raise exception 'not_enough_questions' using errcode = 'P0002';
  end if;
  insert into public.wifu_attempts (user_id, exam_type, subject, marks, negative_mark,
    question_ids, pool, organisation, exam_name, year)
  values (v.user_id, v.exam_type, v.subject, cardinality(v_ids), v.negative_mark,
    v_ids, v.pool, v.organisation, v.exam_name, v.year)
  returning id into v_id;
  return v_id;
end;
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
    'id', v.id, 'exam_type', v.exam_type, 'subject', v.subject, 'marks', v.marks,
    'answers', v.answers, 'correct', v.correct, 'wrong', v.wrong,
    'negative_mark', v.negative_mark, 'score', v.score,
    'organisation', v.organisation, 'exam_name', v.exam_name, 'year', v.year,
    'started_at', v.started_at, 'submitted_at', v.submitted_at,
    'questions', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', q.id, 'stem', q.stem, 'options', q.options,
        'source', public.wifu_source(q), 'also_in', public.wifu_also_in(q),
        'review_note', q.review_note,
        'correct_index', case when v.submitted_at is not null then q.correct_index end)
        order by t.ord)
      from unnest(v.question_ids) with ordinality as t(qid, ord)
      join public.wifu_questions q on q.id = t.qid), '[]'::jsonb));
end;
$$;

-- Questions with a review note may be used when nothing is missing; the note is shown.
update public.wifu_questions set status = 'live'
where status = 'review' and review_note <> '' and correct_index is not null and '' <> all (options);

create or replace function public.wifu_revision(p_result text, p_organisation text, p_exam_name text,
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
      'review_note', (question).review_note, 'times_correct', correct, 'times_wrong', wrong, 'repeats_left', repeats_left)
      order by last_at desc, question_id) from page), '[]'::jsonb));
$$;

-- The revision page: the user's own questions by last result, 20 per page, newest first.
create function public.wifu_revision(p_result text, p_page int)
returns jsonb
language sql stable security definer set search_path = ''
as $$
  select public.wifu_revision(p_result, '', '', null, p_page);
$$;

-- As before, plus the subject. A subject that was only guessed never replaces a saved one.
create or replace function public.wifu_import_questions(p_rows jsonb)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_added int;
  v_updated int;
begin
  if not public.is_admin() then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if jsonb_typeof(p_rows) <> 'array' or jsonb_array_length(p_rows) > 500 then
    raise exception 'invalid_rows' using errcode = '22023';
  end if;

  with input as (
    select r.*, md5(r.import_key) as key from jsonb_to_recordset(p_rows) as r(
      subject text, subject_guessed boolean, stem text, options text[], correct_index smallint,
      exam_name text, organisation text, year smallint, page int, number int, status text,
      review_note text, import_key text)
  ), saved as (
    insert into public.wifu_questions as q (subject, stem, options, correct_index, exam_name,
      organisation, year, page, number, status, review_note, import_key)
    select case when i.subject_guessed then coalesce(old.subject, i.subject)
                else coalesce(i.subject, old.subject, 'gk') end,
      i.stem, i.options, i.correct_index, i.exam_name,
      i.organisation, i.year, i.page, i.number, i.status, i.review_note, i.key
    from input i left join public.wifu_questions old on old.import_key = i.key
    on conflict (import_key) do update set
      subject = excluded.subject, stem = excluded.stem, options = excluded.options,
      correct_index = excluded.correct_index, exam_name = excluded.exam_name,
      organisation = excluded.organisation, year = excluded.year, page = excluded.page,
      number = excluded.number, status = excluded.status, review_note = excluded.review_note
    where not q.edited
    returning (xmax = 0) as is_new
  )
  select count(*) filter (where is_new), count(*) filter (where not is_new)
    into v_added, v_updated from saved;

  return jsonb_build_object('added', v_added, 'updated', v_updated,
    'kept', jsonb_array_length(p_rows) - v_added - v_updated);
end;
$$;

revoke execute on function public.wifu_seen(uuid), public.wifu_subjects(),
  public.wifu_start_exam(text, int, numeric), public.wifu_retake_exam(uuid),
  public.wifu_revision(text, int)
  from public, anon, authenticated;
grant execute on function public.wifu_subjects() to anon, authenticated;
grant execute on function public.wifu_start_exam(text, int, numeric),
  public.wifu_retake_exam(uuid), public.wifu_revision(text, int) to authenticated;
