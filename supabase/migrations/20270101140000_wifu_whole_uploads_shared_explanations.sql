-- Uploads are all or nothing, and each question has one explanation that everybody sees.
-- Run before the new website is deployed; the old one keeps working.

-- ---------------------------------------------------------------------------
-- Uploads
-- ---------------------------------------------------------------------------
-- The rows of an upload wait as 'review', which hides them, until the whole file is in.
alter table public.wifu_questions add column upload_id uuid;
create index wifu_questions_upload_idx on public.wifu_questions (upload_id)
  where upload_id is not null;

-- Removes what an unfinished upload left behind. Finished uploads have no upload_id.
create function public.wifu_upload_clear()
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  delete from public.wifu_questions where upload_id is not null and status = 'review';
end;
$$;

-- Adds a part of a file, still hidden. Returns how many rows were duplicates.
create function public.wifu_upload_rows(p_upload uuid, p_rows jsonb)
returns int
language plpgsql security definer set search_path = ''
as $$
declare
  r record;
  v_duplicates int := 0;
begin
  if not public.is_admin() then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if p_upload is null or jsonb_typeof(p_rows) <> 'array' or jsonb_array_length(p_rows) > 500 then
    raise exception 'invalid_rows' using errcode = '22023';
  end if;
  -- Two uploads at the same moment must not both add the same question.
  perform pg_advisory_xact_lock(hashtextextended('wifu_add_questions', 0));

  for r in
    select i.*, md5(i.import_key) as key from jsonb_to_recordset(p_rows) as i(
      subject text, stem text, options text[], correct_index smallint, exam_name text,
      organisation text, year smallint, page int, number int, review_note text, import_key text)
  loop
    if exists (
        -- The same place in the same paper.
        select 1 from public.wifu_questions q where q.import_key = r.key
      ) or exists (
        -- The same question with the same right answer.
        select 1 from public.wifu_questions q
        where q.qkey = md5(public.wifu_plain(r.stem || '|' || r.options[r.correct_index + 1]))
      ) or exists (
        select 1 from public.wifu_questions q
        where md5(public.wifu_plain(q.stem)) = md5(public.wifu_plain(r.stem))
          and (
            -- The same question and options, in any order, even if the right answer differs.
            (select array_agg(lower(btrim(o)) order by lower(btrim(o))) from unnest(q.options) o)
              = (select array_agg(lower(btrim(o)) order by lower(btrim(o))) from unnest(r.options) o)
            -- The same word of a language.
            or (q.subject = r.subject and r.subject in ('chinese', 'german')
              and r.stem like 'What does “%” mean?')
          )
      )
    then
      v_duplicates := v_duplicates + 1;
      continue;
    end if;
    insert into public.wifu_questions (subject, stem, options, correct_index, exam_name,
      organisation, year, page, number, status, review_note, import_key, upload_id)
    values (r.subject, r.stem, r.options, r.correct_index, r.exam_name,
      r.organisation, r.year, r.page, r.number, 'review', r.review_note, r.key, p_upload);
  end loop;

  return v_duplicates;
end;
$$;

-- Shows all rows of a file at once, or fails when some are missing.
-- Returns [{ "subject", "part", "n" }].
create function public.wifu_upload_finish(p_upload uuid, p_expected int)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_added jsonb;
  v_count int;
begin
  if not public.is_admin() then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  with done as (
    update public.wifu_questions set status = 'live', upload_id = null
    where upload_id = p_upload returning *
  ), groups as (
    select d.subject, case when d.subject in ('chinese', 'german') then d.exam_name
      else coalesce(d.year::text, 'none') end as part, count(*) as n
    from done d group by 1, 2 order by 1, 2
  )
  select coalesce(sum(n), 0), coalesce(jsonb_agg(jsonb_build_object(
    'subject', subject, 'part', part, 'n', n)), '[]'::jsonb)
  into v_count, v_added from groups;
  if v_count <> p_expected then
    raise exception 'incomplete_upload' using errcode = '22023';
  end if;
  return v_added;
end;
$$;

-- ---------------------------------------------------------------------------
-- Explanations
-- ---------------------------------------------------------------------------
-- wifu_explanations stays as the log of requests, for the daily limit.
create table public.wifu_question_explanations (
  question_id uuid primary key references public.wifu_questions (id) on delete cascade,
  version text not null,
  explanation text not null check (length(explanation) between 1 and 8000),
  created_at timestamptz not null default now()
);
alter table public.wifu_question_explanations enable row level security;
revoke all on public.wifu_question_explanations from public, anon, authenticated;

-- The hash of a secret that only the website's server knows. Everybody reads the
-- explanations, so a user must not be able to write one.
create table public.wifu_server_key (
  only_row boolean primary key default true check (only_row),
  hash text not null
);
alter table public.wifu_server_key enable row level security;
revoke all on public.wifu_server_key from public, anon, authenticated;

-- Internal: changes when the question is edited, so an outdated explanation is not shown.
create function public.wifu_version(q public.wifu_questions)
returns text
language sql stable set search_path = ''
as $$
  select md5(jsonb_build_array(q.stem, q.options, q.correct_index)::text);
$$;

-- Internal: the saved explanation of a question, or null.
create function public.wifu_explanation(q public.wifu_questions)
returns text
language sql stable set search_path = ''
as $$
  select e.explanation from public.wifu_question_explanations e
  where e.question_id = q.id and e.version = public.wifu_version(q);
$$;

insert into public.wifu_question_explanations (question_id, version, explanation, created_at)
select distinct on (e.question_id) e.question_id, e.version, e.explanation, e.created_at
from public.wifu_explanations e
join public.wifu_questions q on q.id = e.question_id and e.version = public.wifu_version(q)
where e.explanation <> ''
order by e.question_id, e.created_at;

-- The saved explanation, whoever asked for it, or else the question to send to the AI.
create or replace function public.wifu_explain(p_question uuid)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  q public.wifu_questions%rowtype;
  v_text text;
  v_id uuid;
begin
  select * into q from public.wifu_questions where id = p_question;
  -- Only after the exam is handed in: an explanation gives the answer away.
  if not found or not exists (select 1 from public.wifu_attempts
      where user_id = v_uid and submitted_at is not null and p_question = any (question_ids)) then
    raise exception 'question_not_found' using errcode = 'P0002';
  end if;
  v_text := public.wifu_explanation(q);
  if v_text is not null then
    return jsonb_build_object('explanation', v_text);
  end if;
  perform pg_advisory_xact_lock(hashtextextended('wifu_explain:' || v_uid, 0));
  if (select count(*) from public.wifu_explanations
      where user_id = v_uid and created_at > now() - interval '1 day') >= 100 then
    raise exception 'daily_limit' using errcode = '54000';
  end if;
  insert into public.wifu_explanations (user_id, question_id, version)
  values (v_uid, p_question, public.wifu_version(q)) returning id into v_id;
  return jsonb_build_object('request', v_id, 'version', public.wifu_version(q),
    'stem', q.stem, 'options', q.options, 'correct_index', q.correct_index);
end;
$$;

-- Saves the one explanation of a question and returns it. If somebody else's came first,
-- that one is kept and returned.
create function public.wifu_share_explanation(p_question uuid, p_version text, p_text text,
  p_secret text)
returns text
language plpgsql security definer set search_path = ''
as $$
begin
  if not exists (select 1 from public.wifu_server_key
      where hash = encode(sha256(convert_to(p_secret, 'UTF8')), 'hex')) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  insert into public.wifu_question_explanations as e (question_id, version, explanation)
  values (p_question, p_version, left(p_text, 8000))
  on conflict (question_id) do update
    set version = excluded.version, explanation = excluded.explanation, created_at = now()
    where e.version <> excluded.version;
  return (select explanation from public.wifu_question_explanations
    where question_id = p_question);
end;
$$;

-- As before, plus the explanation.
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
        'explanation', case when v.submitted_at is not null then public.wifu_explanation(q) end,
        'correct_index', case when v.submitted_at is not null then q.correct_index end)
        order by t.ord)
      from unnest(v.question_ids) with ordinality as t(qid, ord)
      join public.wifu_questions q on q.id = t.qid), '[]'::jsonb));
end;
$$;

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
      'review_note', (question).review_note,
      'explanation', public.wifu_explanation(question), 'times_correct', correct, 'times_wrong', wrong, 'repeats_left', repeats_left)
      order by last_at desc, question_id) from page), '[]'::jsonb));
$$;

revoke execute on function public.wifu_upload_clear(), public.wifu_upload_rows(uuid, jsonb),
  public.wifu_upload_finish(uuid, int), public.wifu_version(public.wifu_questions),
  public.wifu_explanation(public.wifu_questions),
  public.wifu_share_explanation(uuid, text, text, text)
  from public, anon, authenticated;
grant execute on function public.wifu_upload_clear(), public.wifu_upload_rows(uuid, jsonb),
  public.wifu_upload_finish(uuid, int), public.wifu_share_explanation(uuid, text, text, text)
  to authenticated;
