-- The whole database: admins, questions, attempts.
--
-- Security model: browsers never read the questions table directly. Signed-in users go
-- through the functions below, which hide the correct answers until an exam is submitted.

-- ---------------------------------------------------------------------------
-- Admins. Added by hand: Supabase → Table Editor → admins → Insert row (email).
-- ---------------------------------------------------------------------------
create table public.admins (
  email text primary key check (email = lower(btrim(email)) and email like '%_@_%'),
  created_at timestamptz not null default now()
);

-- An admin must be listed above AND have signed in with that Google account.
create function public.is_admin()
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1
    from auth.users u
    join public.admins a on a.email = lower(u.email)
    where u.id = (select auth.uid())
      and u.raw_app_meta_data -> 'providers' ? 'google'
  );
$$;

-- ---------------------------------------------------------------------------
-- Questions
-- ---------------------------------------------------------------------------
create table public.questions (
  id uuid primary key default gen_random_uuid(),
  exam_type text not null check (exam_type in ('bcs', 'other')),
  stem text not null check (char_length(btrim(stem)) between 1 and 4000),
  options text[] not null check (cardinality(options) = 4 and array_position(options, null) is null),
  correct_index smallint check (correct_index between 0 and 3),
  exam_name text not null default '' check (char_length(exam_name) <= 200),
  organisation text not null default '' check (char_length(organisation) <= 200),
  year smallint check (year between 1950 and 2100),
  page int,
  number int,
  -- Only 'live' questions appear in exams; 'review' ones wait for an admin.
  status text not null default 'review' check (status in ('live', 'review')),
  review_note text not null default '' check (char_length(review_note) <= 500),
  -- Identifies a CSV row, so uploading a corrected file updates instead of duplicating.
  import_key text unique,
  -- Edited on the site: later CSV uploads leave the question alone.
  edited boolean not null default false,
  created_at timestamptz not null default now(),
  constraint live_questions_are_complete
    check (status <> 'live' or (correct_index is not null and '' <> all (options)))
);
create index questions_pick_idx on public.questions (status, exam_type);

-- ---------------------------------------------------------------------------
-- Attempts
-- ---------------------------------------------------------------------------
create table public.attempts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  exam_type text not null check (exam_type in ('all', 'bcs', 'other')),
  marks int not null check (marks between 10 and 100),
  question_ids uuid[] not null,
  answers jsonb not null default '{}'::jsonb,
  correct int not null default 0,
  wrong int not null default 0,
  started_at timestamptz not null default now(),
  submitted_at timestamptz
);
create index attempts_user_idx on public.attempts (user_id, started_at desc);

-- ---------------------------------------------------------------------------
-- Access rules
-- ---------------------------------------------------------------------------
revoke all on public.admins, public.questions, public.attempts from anon, authenticated;
grant select, update, delete on public.questions to authenticated;
grant select on public.attempts to authenticated;

alter table public.admins enable row level security;
alter table public.questions enable row level security;
alter table public.attempts enable row level security;

create policy "Admins manage questions" on public.questions for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));
create policy "Users read own attempts" on public.attempts for select to authenticated
  using (user_id = (select auth.uid()));

-- ---------------------------------------------------------------------------
-- Functions for everyone
-- ---------------------------------------------------------------------------

-- Called once a day so a free Supabase project is not paused.
create function public.ping() returns timestamptz
language sql stable set search_path = '' as $$ select now(); $$;

create function public.exam_counts()
returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'bcs', count(*) filter (where exam_type = 'bcs'),
    'other', count(*) filter (where exam_type = 'other'))
  from public.questions where status = 'live';
$$;

-- ---------------------------------------------------------------------------
-- Functions for signed-in users
-- ---------------------------------------------------------------------------

-- One question = one mark.
create function public.start_exam(p_type text, p_marks int)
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
     or p_marks is null or p_marks not between 10 and 100 then
    raise exception 'invalid_exam' using errcode = '22023';
  end if;

  select array_agg(id) into v_ids from (
    select id from public.questions
    where status = 'live' and (p_type = 'all' or exam_type = p_type)
    order by random() limit p_marks
  ) q;
  if coalesce(cardinality(v_ids), 0) < p_marks then
    raise exception 'not_enough_questions' using errcode = 'P0002';
  end if;

  insert into public.attempts (user_id, exam_type, marks, question_ids)
  values (v_uid, p_type, p_marks, v_ids) returning id into v_id;
  return v_id;
end;
$$;

-- An exam with its questions in order. Correct answers are null until it is submitted.
create function public.get_exam(p_id uuid)
returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  v public.attempts%rowtype;
begin
  select * into v from public.attempts where id = p_id and user_id = auth.uid();
  if not found then
    raise exception 'exam_not_found' using errcode = 'P0002';
  end if;
  return jsonb_build_object(
    'id', v.id, 'exam_type', v.exam_type, 'marks', v.marks, 'answers', v.answers,
    'correct', v.correct, 'wrong', v.wrong,
    'started_at', v.started_at, 'submitted_at', v.submitted_at,
    'questions', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', q.id, 'stem', q.stem, 'options', q.options,
        'source', concat_ws(' · ', nullif(q.organisation, ''), nullif(q.exam_name, ''), q.year),
        'correct_index', case when v.submitted_at is not null then q.correct_index end)
        order by t.ord)
      from unnest(v.question_ids) with ordinality as t(qid, ord)
      join public.questions q on q.id = t.qid), '[]'::jsonb));
end;
$$;

-- p_answers: { "<question id>": 0..3 }. Submitting twice keeps the first result.
create function public.submit_exam(p_id uuid, p_answers jsonb)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v public.attempts%rowtype;
  v_answers jsonb;
  v_correct int;
  v_wrong int;
begin
  select * into v from public.attempts where id = p_id and user_id = auth.uid() for update;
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
  from public.questions q
  where q.id = any (v.question_ids)
    and p_answers ->> q.id::text in ('0', '1', '2', '3');

  update public.attempts set
    answers = v_answers, correct = v_correct, wrong = v_wrong,
    submitted_at = now()
  where id = v.id;
end;
$$;

-- ---------------------------------------------------------------------------
-- Functions for admins
-- ---------------------------------------------------------------------------

-- Saves up to 500 CSV rows. Returns { added, updated, kept }; "kept" rows were edited on
-- the site and are not overwritten.
create function public.import_questions(p_rows jsonb)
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
    select * from jsonb_to_recordset(p_rows) as r(
      exam_type text, stem text, options text[], correct_index smallint, exam_name text,
      organisation text, year smallint, page int, number int, status text,
      review_note text, import_key text)
  ), saved as (
    insert into public.questions as q (exam_type, stem, options, correct_index, exam_name,
      organisation, year, page, number, status, review_note, import_key)
    select exam_type, stem, options, correct_index, exam_name,
      organisation, year, page, number, status, review_note, md5(import_key)
    from input
    on conflict (import_key) do update set
      exam_type = excluded.exam_type, stem = excluded.stem, options = excluded.options,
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

-- ---------------------------------------------------------------------------
-- Who may call what
-- ---------------------------------------------------------------------------
revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on function public.ping(), public.exam_counts() to anon, authenticated;
grant execute on function public.is_admin(), public.start_exam(text, int),
  public.get_exam(uuid), public.submit_exam(uuid, jsonb), public.import_questions(jsonb)
  to authenticated;
