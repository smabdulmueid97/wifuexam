-- Exams by level (languages) or year (the rest), deleting exams, resetting progress, and
-- saved explanations. Run before the new website is deployed; the old one keeps working.

-- Internal: the level or year a question belongs to: 'HSK 1', 'German A1', '2021' or 'none'.
create function public.wifu_part(q public.wifu_questions)
returns text
language sql immutable set search_path = ''
as $$
  select case when q.subject in ('chinese', 'german') then q.exam_name
              else coalesce(q.year::text, 'none') end;
$$;

-- Questions the user has not had yet: { "german": { "": 16000, "German A1": 1000, ... } }.
-- The empty key is the whole subject. Finished parts stay in the list with 0.
create function public.wifu_parts()
returns jsonb
language sql stable security definer set search_path = ''
as $$
  select coalesce(jsonb_object_agg(subject, parts), '{}'::jsonb) from (
    select subject, jsonb_object_agg(part, n) as parts from (
      select q.subject, case when grouping(x.part) = 1 then '' else x.part end as part,
        count(distinct q.qkey) filter (where s.qkey is null) as n
      from public.wifu_questions q
      cross join lateral (select public.wifu_part(q) as part) x
      left join public.wifu_seen(auth.uid()) s on s.qkey = q.qkey
      where q.status = 'live'
      group by grouping sets ((q.subject), (q.subject, x.part))
    ) c group by subject
  ) d;
$$;

-- As before, plus an optional level or year ('' = any).
create function public.wifu_start_exam(p_subject text, p_marks int, p_negative numeric, p_part text)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_part text := coalesce(p_part, '');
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
      and (v_part = '' or public.wifu_part(q) = v_part)
      and q.qkey not in (select s.qkey from public.wifu_seen(v_uid) s)
    order by q.qkey, random()
  ), picked as (
    select id from one_copy order by level, random() limit p_marks
  )
  select array_agg(id order by random()) into v_ids from picked;
  if v_ids is null then
    raise exception 'not_enough_questions' using errcode = 'P0002';
  end if;

  insert into public.wifu_attempts
    (user_id, subject, marks, negative_mark, question_ids, exam_name, year)
  values (v_uid, p_subject, cardinality(v_ids), p_negative, v_ids,
    case when p_subject in ('chinese', 'german') then v_part else '' end,
    case when v_part ~ '^[0-9]{4}$' then v_part::smallint end)
  returning id into v_id;
  return v_id;
end;
$$;

create or replace function public.wifu_start_exam(p_subject text, p_marks int, p_negative numeric)
returns uuid
language sql security definer set search_path = ''
as $$
  select public.wifu_start_exam(p_subject, p_marks, p_negative, '');
$$;

-- Removes one of the user's exams as if it was never taken. Its questions can come again,
-- unless another exam (a retake, for example) still has them.
create function public.wifu_delete_exam(p_id uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_submitted timestamptz;
  v uuid;
begin
  perform pg_advisory_xact_lock(hashtextextended('wifu_start:' || v_uid, 0));
  delete from public.wifu_attempts where id = p_id and user_id = v_uid
  returning submitted_at into v_submitted;
  if not found then
    raise exception 'exam_not_found' using errcode = 'P0002';
  end if;
  if v_submitted is null then return; end if;
  -- Revision is counted again from the exams that are left.
  delete from public.wifu_stats where user_id = v_uid;
  for v in select id from public.wifu_attempts
    where user_id = v_uid and submitted_at is not null order by submitted_at
  loop
    perform public.wifu_record_stats(v);
  end loop;
end;
$$;

-- Clears all of the user's own exams and revision.
create function public.wifu_reset()
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('wifu_start:' || v_uid, 0));
  delete from public.wifu_attempts where user_id = v_uid;
  delete from public.wifu_stats where user_id = v_uid;
end;
$$;

-- One row per request to the AI. Saved per user, so nobody can change what others read.
create table public.wifu_explanations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  question_id uuid not null references public.wifu_questions (id) on delete cascade,
  -- Changes when the question is edited, so an outdated explanation is not shown.
  version text not null,
  explanation text not null default '' check (length(explanation) <= 8000),
  created_at timestamptz not null default now()
);
create index wifu_explanations_user_idx on public.wifu_explanations (user_id, created_at);
create index wifu_explanations_question_idx on public.wifu_explanations (question_id);
alter table public.wifu_explanations enable row level security;
revoke all on public.wifu_explanations from public, anon, authenticated;

-- The saved explanation, or the question and a request id. At most 100 requests a day.
create function public.wifu_explain(p_question uuid)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  q public.wifu_questions%rowtype;
  v_version text;
  v_text text;
  v_id uuid;
begin
  select * into q from public.wifu_questions where id = p_question;
  -- Only after the exam is handed in: an explanation gives the answer away.
  if not found or not exists (select 1 from public.wifu_attempts
      where user_id = v_uid and submitted_at is not null and p_question = any (question_ids)) then
    raise exception 'question_not_found' using errcode = 'P0002';
  end if;
  v_version := md5(jsonb_build_array(q.stem, q.options, q.correct_index)::text);
  select explanation into v_text from public.wifu_explanations
  where user_id = v_uid and question_id = p_question and version = v_version and explanation <> ''
  order by created_at desc limit 1;
  if found then
    return jsonb_build_object('explanation', v_text);
  end if;
  perform pg_advisory_xact_lock(hashtextextended('wifu_explain:' || v_uid, 0));
  if (select count(*) from public.wifu_explanations
      where user_id = v_uid and created_at > now() - interval '1 day') >= 100 then
    raise exception 'daily_limit' using errcode = '54000';
  end if;
  insert into public.wifu_explanations (user_id, question_id, version)
  values (v_uid, p_question, v_version) returning id into v_id;
  return jsonb_build_object('request', v_id, 'stem', q.stem, 'options', q.options,
    'correct_index', q.correct_index);
end;
$$;

create function public.wifu_save_explanation(p_request uuid, p_text text)
returns void
language sql security definer set search_path = ''
as $$
  update public.wifu_explanations set explanation = left(p_text, 8000)
  where id = p_request and user_id = auth.uid() and explanation = '';
$$;

revoke execute on function public.wifu_part(public.wifu_questions), public.wifu_parts(),
  public.wifu_start_exam(text, int, numeric, text), public.wifu_delete_exam(uuid),
  public.wifu_reset(), public.wifu_explain(uuid), public.wifu_save_explanation(uuid, text)
  from public, anon, authenticated;
grant execute on function public.wifu_parts() to anon, authenticated;
grant execute on function public.wifu_start_exam(text, int, numeric, text),
  public.wifu_delete_exam(uuid), public.wifu_reset(), public.wifu_explain(uuid),
  public.wifu_save_explanation(uuid, text) to authenticated;
