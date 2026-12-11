-- Run with `supabase test db`. Every statement runs inside one transaction that is rolled back.
begin;
create extension if not exists pgtap with schema extensions;
select plan(10);

insert into auth.users (id, email) values
  ('aaaaaaaa-0000-4000-8000-000000000001', 'quota-a@example.test'),
  ('bbbbbbbb-0000-4000-8000-000000000002', 'quota-b@example.test');

set local role authenticated;
set local request.jwt.claim.sub to 'aaaaaaaa-0000-4000-8000-000000000001';

select lives_ok($$select public.consume_user_quota('question')$$, 'a question within the limit is counted');
select is((select questions_used from public.get_user_quota()), 1, 'today''s question count goes up by one');

do $$
begin
  for i in 1..49 loop
    perform public.consume_user_quota('question');
  end loop;
end
$$;
select throws_ok(
  $$select public.consume_user_quota('question')$$,
  'P0001', 'QUOTA_EXCEEDED', 'the 51st question of the day is refused'
);
select is((select questions_used from public.get_user_quota()), 50, 'the count stops at the limit');

select lives_ok($$select public.consume_user_quota('upload')$$, 'an upload within its own limit is counted');
select is((select uploads_limit from public.get_user_quota()), 10, 'the upload limit is 10 a day');

reset role;
insert into public.usage_counters (user_id, usage_day, questions) values
  ('aaaaaaaa-0000-4000-8000-000000000001', ((now() at time zone 'utc')::date - 1), 50);
set local role authenticated;
set local request.jwt.claim.sub to 'aaaaaaaa-0000-4000-8000-000000000001';
select is((select questions_used from public.get_user_quota()), 50,
  'yesterday''s questions do not count against today');

set local request.jwt.claim.sub to 'bbbbbbbb-0000-4000-8000-000000000002';
select is((select questions_used from public.get_user_quota()), 0, 'another user starts at zero');

reset role;
insert into public.usage_counters (user_id, usage_day, questions) values
  ('bbbbbbbb-0000-4000-8000-000000000002', (now() at time zone 'utc')::date, 799);
set role anon;
select is(public.is_global_budget_exhausted(), true, 'the budget pauses sign-ups at 80% of the day''s total');

reset role;
update public.usage_counters set questions = 100 where user_id = 'bbbbbbbb-0000-4000-8000-000000000002';
set role anon;
select is(public.is_global_budget_exhausted(), false, 'the budget is open while the day''s total is under 80%');

reset role;
select finish();
rollback;
