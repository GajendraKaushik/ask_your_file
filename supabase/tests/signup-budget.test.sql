-- Run with `supabase test db`. Every statement runs inside one transaction that is rolled back.
begin;
create extension if not exists pgtap with schema extensions;
select plan(3);

insert into auth.users (id, email) values
  ('cccccccc-0000-4000-8000-000000000003', 'budget@example.test');

set local role anon;
select is(public.is_global_budget_exhausted(), false, 'sign-ups stay open with no questions today');

reset role;
insert into public.usage_counters (user_id, usage_day, questions) values
  ('cccccccc-0000-4000-8000-000000000003', (now() at time zone 'utc')::date, 239);
set local role anon;
select is(public.is_global_budget_exhausted(), false, 'sign-ups stay open just under 80% of the budget');

reset role;
update public.usage_counters set questions = 240
where user_id = 'cccccccc-0000-4000-8000-000000000003';
set local role anon;
select is(public.is_global_budget_exhausted(), true, 'sign-ups pause at 80% of the budget');

reset role;
select finish();
rollback;
