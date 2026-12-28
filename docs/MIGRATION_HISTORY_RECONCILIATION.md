# Supabase migration history reconciliation

**Checked:** 2026-12-28  
**Project:** `ykzaibnvikdmmjjbcopu`

## Verified state

- Live Supabase migration history contains **84** applied migration versions.
- The repository currently contains **19** migration files: three bootstrap files named `0001`–`0003` and 16 timestamped files.
- 16 timestamped repository files match versions in the live migration history.
- **68 live migration versions do not have corresponding timestamped SQL files in the current repository.**
- The three recent timestamp mismatches found during the review have been corrected in GitHub. A new hardening migration was also added and applied:
  - `20261228005522_yobbuko_cash_collection_realtime_updates.sql`
  - `20261228011702_yobbuko_operations_console_realtime_tables.sql`
  - `20261228044502_revoke_spatial_ref_sys_client_write_privileges.sql`
  - `20261228051656_harden_postgis_rpc_and_cash_collection_indexes.sql` (new migration, not a filename correction)
  - `20261228054121_admin_customer_directory_summary.sql` (new migration, applied to production and merged to `main`)

The `0001`–`0003` bootstrap files are not recorded under those versions in the live migration history. They may consolidate earlier schema work, but that equivalence has not been demonstrated by a clean-database replay.

## Safety decision

**Do not run `supabase db push` against production, and do not mark missing versions as applied or create empty placeholder migrations.** The repository and live migration history are not yet proven to be a replayable, one-to-one migration chain. Guessing the missing SQL could leave a new environment with a different schema or security posture.

## Missing live migration source files

- `20261222030419_yobbuko_backend_schema_v0_1.sql` — present in the live Supabase migration history; source file is not currently in this repository.
- `20261222030600_yobbuko_backend_hardening_v0_2.sql` — present in the live Supabase migration history; source file is not currently in this repository.
- `20261222030612_yobbuko_security_hardening_v0_3.sql` — present in the live Supabase migration history; source file is not currently in this repository.
- `20261222030628_yobbuko_pricing_payments_dispatch_foundation_v0_4.sql` — present in the live Supabase migration history; source file is not currently in this repository.
- `20261222030642_yobbuko_auth_location_pricing_order_functions_v0_5.sql` — present in the live Supabase migration history; source file is not currently in this repository.
- `20261222030703_yobbuko_dispatch_offers_and_delivery_pin_v0_6.sql` — present in the live Supabase migration history; source file is not currently in this repository.
- `20261222030729_yobbuko_rls_policy_performance_and_function_grants_v0_7.sql` — present in the live Supabase migration history; source file is not currently in this repository.
- `20261222030740_yobbuko_policy_and_foreign_key_index_cleanup_v0_8.sql` — present in the live Supabase migration history; source file is not currently in this repository.
- `20261222030753_yobbuko_dispatch_accept_reject_expiry_v0_9.sql` — present in the live Supabase migration history; source file is not currently in this repository.
- `20261222031135_yobbuko_admin_read_access_v0_10.sql` — present in the live Supabase migration history; source file is not currently in this repository.
- `20261222031159_yobbuko_dispatch_pin_reset_on_reassignment_v0_11.sql` — present in the live Supabase migration history; source file is not currently in this repository.
- `20261222031222_yobbuko_rls_policy_consolidation_and_postgis_rpc_restrictions_v0_12.sql` — present in the live Supabase migration history; source file is not currently in this repository.
- `20261222031452_yobbuko_postgis_public_rpc_and_table_access_restrictions_v0_13.sql` — present in the live Supabase migration history; source file is not currently in this repository.
- `20261222031535_yobbuko_delivery_realtime_publication_v0_15.sql` — present in the live Supabase migration history; source file is not currently in this repository.
- `20261222031619_yobbuko_delivery_pin_column_privileges_v0_16.sql` — present in the live Supabase migration history; source file is not currently in this repository.
- `20261222031817_yobbuko_payment_and_idempotency_client_column_restrictions_v0_17.sql` — present in the live Supabase migration history; source file is not currently in this repository.
- `20261222032149_yobbuko_rpc_minimal_returns_and_rejection_redispatch_v0_18.sql` — present in the live Supabase migration history; source file is not currently in this repository.
- `20261222032206_yobbuko_revoke_public_execute_on_customer_rider_rpcs_v0_19.sql` — present in the live Supabase migration history; source file is not currently in this repository.
- `20261222032357_yobbuko_customer_safe_delivery_tracking_rpc_v0_20.sql` — present in the live Supabase migration history; source file is not currently in this repository.
- `20261222032651_yobbuko_restrict_legacy_postgis_admin_helpers_v0_21.sql` — present in the live Supabase migration history; source file is not currently in this repository.
- `20261222034045_yobbuko_atomic_rider_activation_v0_22.sql` — present in the live Supabase migration history; source file is not currently in this repository.
- `20261222034615_yobbuko_admin_atomic_rider_approval_v0_23.sql` — present in the live Supabase migration history; source file is not currently in this repository.
- `20261222035416_yobbuko_idempotent_delivery_pin_issuance_v0_24.sql` — present in the live Supabase migration history; source file is not currently in this repository.
- `20261222035513_yobbuko_restrict_spatial_ref_sys_client_writes_v0_25.sql` — present in the live Supabase migration history; source file is not currently in this repository.
- `20261225052720_restrict_delivery_quotes_to_service_zone.sql` — present in the live Supabase migration history; source file is not currently in this repository.
- `20261225052836_add_rider_self_service_onboarding.sql` — present in the live Supabase migration history; source file is not currently in this repository.
- `20261225054234_revoke_unneeded_truncate_grants.sql` — present in the live Supabase migration history; source file is not currently in this repository.
- `20261225054318_restrict_direct_client_table_mutations.sql` — present in the live Supabase migration history; source file is not currently in this repository.
- `20261225054326_grant_authenticated_delivery_reads.sql` — present in the live Supabase migration history; source file is not currently in this repository.
- `20261225054347_allow_riders_to_order_deliveries.sql` — present in the live Supabase migration history; source file is not currently in this repository.
- `20261225054452_allow_delivery_participant_tracking.sql` — present in the live Supabase migration history; source file is not currently in this repository.
- `20261225054733_revoke_client_access_to_spatial_reference_table.sql` — present in the live Supabase migration history; source file is not currently in this repository.
- `20261225054737_restrict_postgis_estimated_extent_rpc.sql` — present in the live Supabase migration history; source file is not currently in this repository.
- `20261225055458_include_delivery_route_coordinates_in_tracking.sql` — present in the live Supabase migration history; source file is not currently in this repository.
- `20261225061242_validate_delivery_inputs_server_side.sql` — present in the live Supabase migration history; source file is not currently in this repository.
- `20261225061500_enforce_delivery_field_constraints.sql` — present in the live Supabase migration history; source file is not currently in this repository.
- `20261225062516_optimize_rider_dispatch_candidate_lookup.sql` — present in the live Supabase migration history; source file is not currently in this repository.
- `20261225062622_index_financial_payment_and_location_history_access.sql` — present in the live Supabase migration history; source file is not currently in this repository.
- `20261225084542_enforce_one_active_delivery_per_rider.sql` — present in the live Supabase migration history; source file is not currently in this repository.
- `20261225084929_prevent_reactivating_unapproved_riders_after_offer_release.sql` — present in the live Supabase migration history; source file is not currently in this repository.
- `20261225084958_keep_unapproved_riders_offline_after_delivery_completion.sql` — present in the live Supabase migration history; source file is not currently in this repository.
- `20261225085017_schedule_expired_dispatch_offer_cleanup.sql` — present in the live Supabase migration history; source file is not currently in this repository.
- `20261225085106_require_positive_delivery_and_payment_amounts.sql` — present in the live Supabase migration history; source file is not currently in this repository.
- `20261225085408_index_expired_dispatch_offer_cleanup.sql` — present in the live Supabase migration history; source file is not currently in this repository.
- `20261225085438_add_idempotent_delivery_sms_notification_queue.sql` — present in the live Supabase migration history; source file is not currently in this repository.
- `20261225085938_validate_service_zone_geometry_and_zone_fare_binding.sql` — present in the live Supabase migration history; source file is not currently in this repository.
- `20261225085946_index_active_service_zone_and_fare_lookups.sql` — present in the live Supabase migration history; source file is not currently in this repository.
- `20261225090001_use_geography_spatial_index_for_zone_coverage.sql` — present in the live Supabase migration history; source file is not currently in this repository.
- `20261225090023_automatically_retry_pending_delivery_dispatch.sql` — present in the live Supabase migration history; source file is not currently in this repository.
- `20261225090055_constrain_profile_phone_and_rider_vehicle_values.sql` — present in the live Supabase migration history; source file is not currently in this repository.
- `20261225090202_enforce_global_orange_sms_rate_limit.sql` — present in the live Supabase migration history; source file is not currently in this repository.
- `20261225122502_revoke_client_execute_on_postgis_estimated_extent.sql` — present in the live Supabase migration history; source file is not currently in this repository.
- `20261225123459_add_service_role_notification_event_scan.sql` — present in the live Supabase migration history; source file is not currently in this repository.
- `20261225124652_fix_recipient_phone_validation_regex.sql` — present in the live Supabase migration history; source file is not currently in this repository.
- `20261225124719_use_literal_plus_in_recipient_phone_validation.sql` — present in the live Supabase migration history; source file is not currently in this repository.
- `20261225125135_handle_expired_rider_offer_rejection.sql` — present in the live Supabase migration history; source file is not currently in this repository.
- `20261225125954_index_delivery_sms_notifications_customer_fk.sql` — present in the live Supabase migration history; source file is not currently in this repository.
- `20261225204215_revoke_public_postgis_estimated_extent_execute.sql` — present in the live Supabase migration history; source file is not currently in this repository.
- `20261225204508_harden_yobbuko_security_definer_search_paths.sql` — present in the live Supabase migration history; source file is not currently in this repository.
- `20261225204524_prepare_yobbuko_spatial_functions_for_postgis_extensions_schema.sql` — present in the live Supabase migration history; source file is not currently in this repository.
- `20261225204910_enable_pg_net_in_extensions_schema.sql` — present in the live Supabase migration history; source file is not currently in this repository.
- `20261225204928_secure_internal_token_for_scheduled_notification_worker.sql` — present in the live Supabase migration history; source file is not currently in this repository.
- `20261225204950_schedule_secure_yobbuko_delivery_notification_worker.sql` — present in the live Supabase migration history; source file is not currently in this repository.
- `20261225210121_make_delivery_creation_idempotent.sql` — present in the live Supabase migration history; source file is not currently in this repository.
- `20261225210723_revoke_unused_rider_activation_rpc.sql` — present in the live Supabase migration history; source file is not currently in this repository.
- `20261225211306_revoke_public_postgis_estimatedextent.sql` — present in the live Supabase migration history; source file is not currently in this repository.
- `20261227195603_restrict_postgis_estimated_extent_rpc.sql` — present in the live Supabase migration history; source file is not currently in this repository.
- `20261227195744_lock_down_postgis_metadata_api_access.sql` — present in the live Supabase migration history; source file is not currently in this repository.

## Reconciliation required

1. Recover the original SQL for the missing applied versions from the original development environment, backups, or reviewed commit artifacts.
2. If original SQL cannot be recovered, build a complete baseline from a verified schema-and-privilege export of the live project, including functions, triggers, policies, grants, indexes, publications, and scheduled jobs.
3. Validate the reconstructed chain on a disposable Supabase project/branch and run the database security contract tests.
4. Compare the resulting schema and privileges to production before adopting the chain as the repository source of truth.
5. Keep the PostGIS relocation as a separately coordinated Supabase Support operation; do not drop/recreate the extension to force migration parity.

This is a source-control/reproducibility blocker, not evidence that the currently running production schema is missing these objects. The live database remains the operational source of truth until reconciliation is complete.
