-- Questions the whole app may answer per UTC day on the free model tier. Sign-ups pause at 80% of it.
create or replace function public.global_daily_question_budget()
returns integer
language sql
immutable
set search_path = public, pg_temp
as $$
  select 300
$$;

-- True when every user's questions today reach 80% of the shared budget. Returns only the yes or no.
create or replace function public.is_global_budget_exhausted()
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select coalesce(sum(u.questions), 0)
    >= floor(0.8 * public.global_daily_question_budget())
  from public.usage_counters u
  where u.usage_day = (now() at time zone 'utc')::date
$$;

revoke all on function public.global_daily_question_budget() from public, anon, authenticated;
revoke all on function public.is_global_budget_exhausted() from public;
grant execute on function public.is_global_budget_exhausted() to anon, authenticated;
