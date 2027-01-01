-- Replaced by subjects. Run after the new website is deployed.
drop function public.wifu_start_exam(text, int, numeric, text, int, text, text, int);
drop function public.wifu_filters();
drop function public.wifu_exam_counts();
-- Still used inside wifu_revision(text, int), but no longer callable from outside.
revoke execute on function public.wifu_revision(text, text, text, int, int) from authenticated;
