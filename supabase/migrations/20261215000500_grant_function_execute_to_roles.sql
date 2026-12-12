-- The ingestion worker and the API run as service_role and call helper functions such as
-- assert_version_claim. Hosted projects did not grant execute on them, so jobs failed with
-- "permission denied for function assert_version_claim". Signed-in users also need to run the
-- upload limit and file type checks. These grants match what the local database has.
grant execute on function public.assert_owned_document_pair(uuid, uuid) to service_role;
grant execute on function public.assert_version_claim(uuid, uuid, integer) to service_role;
grant execute on function public.cancel_document_upload(uuid) to service_role;
grant execute on function public.consume_user_quota(text) to service_role;
grant execute on function public.delete_owned_document(uuid) to service_role;
grant execute on function public.document_limits() to service_role, authenticated;
grant execute on function public.get_user_quota() to service_role;
grant execute on function public.global_daily_question_budget() to service_role;
grant execute on function public.is_global_budget_exhausted() to service_role;
grant execute on function public.is_supported_upload_type(text, text) to service_role, authenticated;
grant execute on function public.keep_documents_separate(uuid, uuid) to service_role;
grant execute on function public.mark_document_upload_complete(uuid) to service_role;
grant execute on function public.measure_used_storage_bytes(uuid) to service_role;
grant execute on function public.redact_answers_citing_document(uuid) to service_role;
grant execute on function public.register_document_upload(text, text, text, bigint, text, uuid) to service_role;
grant execute on function public.replace_previous_document(uuid, uuid) to service_role;
grant execute on function public.search_chunks_hybrid(extensions.vector, text, integer, uuid[]) to service_role;
grant execute on function public.user_quota_limit(text) to service_role;
