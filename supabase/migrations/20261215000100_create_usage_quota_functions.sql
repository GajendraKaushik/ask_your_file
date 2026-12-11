-- Daily limits in UTC. The numbers live here once, so the API and the database enforce the same ones.
create or replace function public.user_quota_limit(p_kind text)
returns integer
language sql
immutable
set search_path = public, pg_temp
as $$
  select case p_kind when 'question' then 50 when 'upload' then 10 end
$$;

-- Questions that the shared model budget can spend per UTC day. Set to the real provider allowance.
-- Sign-ups pause at 80% of it, so the free tier never runs out mid-session.
create or replace function public.global_daily_question_budget()
returns integer
language sql
immutable
set search_path = public, pg_temp
as $$
  select 1000
$$;

-- Counts one question or upload against today's limit. The row is created if needed and the increment
-- only happens while under the limit, in one statement, so parallel requests can't overspend.
create or replace function public.consume_user_quota(p_kind text)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user_id uuid := auth.uid();
  v_day date := (now() at time zone 'utc')::date;
  v_limit integer := public.user_quota_limit(p_kind);
  v_updated integer;
begin
  if v_user_id is null then
    raise exception using errcode = 'P0001', message = 'UNAUTHENTICATED';
  end if;
  if v_limit is null then
    raise exception using errcode = 'P0001', message = 'VALIDATION_FAILED';
  end if;

  insert into public.usage_counters (user_id, usage_day)
  values (v_user_id, v_day)
  on conflict (user_id, usage_day) do nothing;

  if p_kind = 'question' then
    update public.usage_counters set questions = questions + 1
    where user_id = v_user_id and usage_day = v_day and questions < v_limit;
  else
    update public.usage_counters set uploads = uploads + 1
    where user_id = v_user_id and usage_day = v_day and uploads < v_limit;
  end if;
  get diagnostics v_updated = row_count;
  if v_updated = 0 then
    raise exception using errcode = 'P0001', message = 'QUOTA_EXCEEDED';
  end if;
end;
$$;

-- Today's use and limits for the signed-in user. Resets at the next UTC midnight.
create or replace function public.get_user_quota()
returns table (
  questions_used integer,
  questions_limit integer,
  uploads_used integer,
  uploads_limit integer,
  resets_at timestamptz
)
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user_id uuid := auth.uid();
  v_day date := (now() at time zone 'utc')::date;
begin
  if v_user_id is null then
    raise exception using errcode = 'P0001', message = 'UNAUTHENTICATED';
  end if;
  return query
  select
    coalesce((select u.questions from public.usage_counters u
              where u.user_id = v_user_id and u.usage_day = v_day), 0),
    public.user_quota_limit('question'),
    coalesce((select u.uploads from public.usage_counters u
              where u.user_id = v_user_id and u.usage_day = v_day), 0),
    public.user_quota_limit('upload'),
    (v_day + 1)::timestamp at time zone 'utc';
end;
$$;

-- True when everyone's questions today reach 80% of the shared budget. Returns only the answer, never counts.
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

revoke all on function public.user_quota_limit(text) from public, anon, authenticated;
revoke all on function public.global_daily_question_budget() from public, anon, authenticated;
revoke all on function public.consume_user_quota(text) from public, anon;
revoke all on function public.get_user_quota() from public, anon;
revoke all on function public.is_global_budget_exhausted() from public;
grant execute on function public.consume_user_quota(text) to authenticated;
grant execute on function public.get_user_quota() to authenticated;
grant execute on function public.is_global_budget_exhausted() to anon, authenticated;
