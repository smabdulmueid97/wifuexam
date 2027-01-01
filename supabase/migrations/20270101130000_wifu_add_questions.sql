-- Uploading only ever adds questions: nothing saved is changed, and duplicates are skipped.

-- The wording without spaces, end punctuation and case, as in wifu_questions.qkey.
create function public.wifu_plain(p_text text)
returns text
language sql immutable set search_path = ''
as $$
  select lower(regexp_replace(p_text, '[[:space:]?.:;,।–—_-]+', '', 'g'));
$$;
create index wifu_questions_plain_idx on public.wifu_questions (md5(public.wifu_plain(stem)));

-- Returns { "added": [{ "subject", "part", "n" }], "duplicates": n }.
create function public.wifu_add_questions(p_rows jsonb)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  r record;
  v_id uuid;
  v_ids uuid[] := '{}';
  v_duplicates int := 0;
begin
  if not public.is_admin() then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if jsonb_typeof(p_rows) <> 'array' or jsonb_array_length(p_rows) > 500 then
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
      organisation, year, page, number, status, review_note, import_key)
    values (r.subject, r.stem, r.options, r.correct_index, r.exam_name,
      r.organisation, r.year, r.page, r.number, 'live', r.review_note, r.key)
    returning id into v_id;
    v_ids := v_ids || v_id;
  end loop;

  return jsonb_build_object('duplicates', v_duplicates, 'added', coalesce((
    select jsonb_agg(jsonb_build_object('subject', subject, 'part', part, 'n', n))
    from (
      select q.subject, public.wifu_part(q) as part, count(*) as n
      from public.wifu_questions q where q.id = any (v_ids) group by 1, 2 order by 1, 2
    ) c), '[]'::jsonb));
end;
$$;

revoke execute on function public.wifu_plain(text), public.wifu_add_questions(jsonb)
  from public, anon, authenticated;
grant execute on function public.wifu_add_questions(jsonb) to authenticated;
-- The index uses it whenever an admin changes a question.
grant execute on function public.wifu_plain(text) to authenticated;
