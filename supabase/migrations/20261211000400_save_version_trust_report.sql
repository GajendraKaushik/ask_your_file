-- Stores the trust report on the version being indexed. Like every other write to a version, it
-- runs only while the job's attempt holds the claim, so a fenced-out worker can't overwrite the
-- report of the attempt that succeeded.
create or replace function public.save_version_trust_report(
  p_version_id uuid,
  p_user_id uuid,
  p_attempt integer,
  p_report jsonb
)
returns void
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
begin
  perform public.assert_version_claim(p_version_id, p_user_id, p_attempt);
  update public.document_versions
  set trust_report = p_report
  where id = p_version_id and user_id = p_user_id;
end;
$$;

revoke execute on function public.save_version_trust_report(uuid, uuid, integer, jsonb)
  from public, anon, authenticated;
grant execute on function public.save_version_trust_report(uuid, uuid, integer, jsonb) to service_role;
