-- One spelling per company and position. lib/csv.ts applies the same list to uploads.
with names (old, new) as (values
  ('Janata Bank Ltd.', 'Janata Bank Limited'),
  ('Sonali Bank Ltd.', 'Sonali Bank Limited'),
  ('Sonali & Janata Bank Ltd.', 'Sonali & Janata Bank'),
  ('Sonali and Janata Bank', 'Sonali & Janata Bank')
), q as (
  update public.wifu_questions t set organisation = new from names where t.organisation = old
)
update public.wifu_attempts t set organisation = new from names where t.organisation = old;

with names (old, new) as (values
  ('Assistant programmer', 'Assistant Programmer'),
  ('Assistant Programmer (AP)', 'Assistant Programmer'),
  ('Assistant Network Engineer (ANE)', 'Assistant Network Engineer'),
  ('Sub-Assistant Director (Tech.)', 'Sub-Assistant Director (Technical)')
), q as (
  update public.wifu_questions t set exam_name = new from names where t.exam_name = old
)
update public.wifu_attempts t set exam_name = new from names where t.exam_name = old;
