-- The API's worker and account code connect as service_role, which bypasses row-level security
-- but still needs table privileges. Hosted projects did not grant these by default, so the
-- ingestion worker failed with "permission denied for table ingestion_jobs" on Render.
grant usage on schema public to service_role;
grant select, insert, update, delete on all tables in schema public to service_role;
grant usage, select on all sequences in schema public to service_role;
alter default privileges in schema public grant select, insert, update, delete on tables to service_role;
alter default privileges in schema public grant usage, select on sequences to service_role;
