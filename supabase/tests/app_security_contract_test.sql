-- YOBBUKO database security contract tests.
-- Run against a disposable Supabase project/branch with the complete, reconciled
-- migration history. The current repository is missing historical migration SQL;
-- do not use `supabase start` as a clean-schema test until the reconciliation
-- documented in docs/MIGRATION_HISTORY_RECONCILIATION.md is complete.
-- These tests assert the intended client/API privilege boundary. They do not
-- remediate the known extension-owned public.spatial_ref_sys/PostGIS findings.

begin;
select plan(16);

select ok(
  (select count(*) = 16
   from pg_catalog.pg_tables
   where schemaname = 'public'
     and tablename <> 'spatial_ref_sys'),
  'the expected 16 YOBBUKO application tables exist'
);

select ok(
  (select count(*) = 16
   from pg_catalog.pg_tables t
   join pg_catalog.pg_class c on c.relname = t.tablename
   join pg_catalog.pg_namespace n on n.oid = c.relnamespace and n.nspname = t.schemaname
   where t.schemaname = 'public'
     and t.tablename <> 'spatial_ref_sys'
     and c.relrowsecurity),
  'RLS is enabled on every YOBBUKO application table'
);

select ok(
  not exists (
    select 1
    from pg_catalog.pg_tables t
    where t.schemaname = 'public'
      and t.tablename <> 'spatial_ref_sys'
      and (
        has_table_privilege('anon', format('%I.%I', t.schemaname, t.tablename), 'INSERT')
        or has_table_privilege('anon', format('%I.%I', t.schemaname, t.tablename), 'UPDATE')
        or has_table_privilege('anon', format('%I.%I', t.schemaname, t.tablename), 'DELETE')
        or (
          t.tablename <> 'cash_collections'
          and (
            has_table_privilege('authenticated', format('%I.%I', t.schemaname, t.tablename), 'INSERT')
            or has_table_privilege('authenticated', format('%I.%I', t.schemaname, t.tablename), 'UPDATE')
            or has_table_privilege('authenticated', format('%I.%I', t.schemaname, t.tablename), 'DELETE')
          )
        )
        or (
          t.tablename = 'cash_collections'
          and (
            has_table_privilege('authenticated', format('%I.%I', t.schemaname, t.tablename), 'UPDATE')
            or has_table_privilege('authenticated', format('%I.%I', t.schemaname, t.tablename), 'DELETE')
          )
        )
      )
  ),
  'client roles have no direct write grants except the guarded cash-collection insert'
);

select ok(
  has_table_privilege('authenticated', 'public.cash_collections', 'INSERT')
  and exists (
    select 1
    from pg_catalog.pg_policies
    where schemaname = 'public'
      and tablename = 'cash_collections'
      and policyname = 'assigned riders can record cash after delivery'
      and cmd = 'INSERT'
      and roles @> array['authenticated']::name[]
  ),
  'cash collection inserts are restricted by the assigned-rider delivery policy'
);

select ok(
  not has_function_privilege('anon', 'public.quote_delivery(double precision,double precision,double precision,double precision)', 'EXECUTE')
  and not has_function_privilege('anon', 'public.create_delivery_from_quote(uuid,text,text,text,text,text,text)', 'EXECUTE')
  and not has_function_privilege('anon', 'public.get_delivery_tracking(uuid)', 'EXECUTE')
  and not has_function_privilege('anon', 'public.apply_as_rider(text)', 'EXECUTE'),
  'anonymous callers cannot invoke customer, tracking or rider RPCs'
);

select ok(
  has_function_privilege('authenticated', 'public.quote_delivery(double precision,double precision,double precision,double precision)', 'EXECUTE')
  and has_function_privilege('authenticated', 'public.create_delivery_from_quote(uuid,text,text,text,text,text,text)', 'EXECUTE')
  and has_function_privilege('authenticated', 'public.get_delivery_tracking(uuid)', 'EXECUTE'),
  'authenticated customers can invoke the guarded quote, create and tracking RPCs'
);

select ok(
  has_function_privilege('authenticated', 'public.apply_as_rider(text)', 'EXECUTE')
  and has_function_privilege('authenticated', 'public.set_rider_availability(boolean)', 'EXECUTE')
  and has_function_privilege('authenticated', 'public.update_rider_location(double precision,double precision)', 'EXECUTE')
  and has_function_privilege('authenticated', 'public.accept_delivery(uuid)', 'EXECUTE')
  and has_function_privilege('authenticated', 'public.reject_delivery_offer(uuid)', 'EXECUTE')
  and has_function_privilege('authenticated', 'public.confirm_delivery_pickup(uuid)', 'EXECUTE')
  and has_function_privilege('authenticated', 'public.confirm_delivery_dropoff(uuid,text)', 'EXECUTE'),
  'authenticated riders can invoke only the intended guarded lifecycle RPCs'
);

select ok(
  not has_function_privilege('authenticated', 'public.assign_nearest_rider(uuid)', 'EXECUTE')
  and has_function_privilege('service_role', 'public.assign_nearest_rider(uuid)', 'EXECUTE')
  and not has_function_privilege('authenticated', 'public.admin_set_rider_approval(uuid,boolean)', 'EXECUTE')
  and has_function_privilege('service_role', 'public.admin_set_rider_approval(uuid,boolean)', 'EXECUTE'),
  'dispatch and rider approval remain service-role-only'
);

select ok(
  exists (
    select 1 from pg_catalog.pg_indexes
    where schemaname = 'public'
      and tablename = 'deliveries'
      and indexname = 'deliveries_source_quote_id_uidx'
      and indexdef ilike '%unique%'
  ),
  'a quote can create at most one delivery through the idempotency index'
);

select ok(
  not has_function_privilege('anon', 'public.set_delivery_pin(uuid,text)', 'EXECUTE')
  and not has_function_privilege('authenticated', 'public.set_delivery_pin(uuid,text)', 'EXECUTE')
  and has_function_privilege('service_role', 'public.set_delivery_pin(uuid,text)', 'EXECUTE')
  and not has_function_privilege('anon', 'public.claim_delivery_sms_notification(uuid,text)', 'EXECUTE')
  and not has_function_privilege('authenticated', 'public.claim_delivery_sms_notification(uuid,text)', 'EXECUTE')
  and has_function_privilege('service_role', 'public.claim_delivery_sms_notification(uuid,text)', 'EXECUTE')
  and not has_function_privilege('anon', 'public.reserve_orange_sms_slot()', 'EXECUTE')
  and not has_function_privilege('authenticated', 'public.reserve_orange_sms_slot()', 'EXECUTE')
  and has_function_privilege('service_role', 'public.reserve_orange_sms_slot()', 'EXECUTE')
  and not has_function_privilege('anon', 'public.get_unprocessed_delivery_notification_events()', 'EXECUTE')
  and not has_function_privilege('authenticated', 'public.get_unprocessed_delivery_notification_events()', 'EXECUTE')
  and has_function_privilege('service_role', 'public.get_unprocessed_delivery_notification_events()', 'EXECUTE')
  and not has_function_privilege('anon', 'public.verify_yobbuko_notification_worker_token(text)', 'EXECUTE')
  and not has_function_privilege('authenticated', 'public.verify_yobbuko_notification_worker_token(text)', 'EXECUTE')
  and has_function_privilege('service_role', 'public.verify_yobbuko_notification_worker_token(text)', 'EXECUTE')
  and not has_function_privilege('anon', 'public.yobbuko_notification_scheduler_ready()', 'EXECUTE')
  and not has_function_privilege('authenticated', 'public.yobbuko_notification_scheduler_ready()', 'EXECUTE')
  and has_function_privilege('service_role', 'public.yobbuko_notification_scheduler_ready()', 'EXECUTE'),
  'PIN storage, SMS queue operations, rate limiting, worker authentication and scheduler readiness are service-role-only'
);

select ok(
  position('extensions.gen_random_bytes(8)' in pg_get_functiondef('public.generate_delivery_reference()'::regprocedure)) > 0,
  'delivery reference generation explicitly resolves pgcrypto in the extensions schema'
);

select ok(
  position('extensions.crypt(' in pg_get_functiondef('public.set_delivery_pin(uuid,text)'::regprocedure)) > 0
  and position('extensions.gen_salt(' in pg_get_functiondef('public.set_delivery_pin(uuid,text)'::regprocedure)) > 0
  and position('extensions.crypt(' in pg_get_functiondef('public.confirm_delivery_dropoff(uuid,text)'::regprocedure)) > 0,
  'delivery PIN hashing and verification explicitly resolve pgcrypto in the extensions schema'
);


select ok(
  not has_table_privilege('anon', 'public.delivery_sms_notifications', 'SELECT')
  and not has_table_privilege('anon', 'public.delivery_sms_notifications', 'INSERT')
  and not has_table_privilege('authenticated', 'public.delivery_sms_notifications', 'SELECT')
  and not has_table_privilege('authenticated', 'public.delivery_sms_notifications', 'INSERT')
  and not has_table_privilege('anon', 'public.orange_sms_rate_limit', 'SELECT')
  and not has_table_privilege('anon', 'public.orange_sms_rate_limit', 'INSERT')
  and not has_table_privilege('authenticated', 'public.orange_sms_rate_limit', 'SELECT')
  and not has_table_privilege('authenticated', 'public.orange_sms_rate_limit', 'INSERT')
  and not has_table_privilege('anon', 'private.yobbuko_notification_worker_secret', 'SELECT')
  and not has_table_privilege('authenticated', 'private.yobbuko_notification_worker_secret', 'SELECT'),
  'SMS queues, rate-limit state and worker secrets are not directly accessible to client roles'
);

select ok(
  exists (
    select 1 from pg_catalog.pg_indexes
    where schemaname = 'public'
      and tablename = 'cash_collections'
      and indexname = 'cash_collections_reconciled_by_idx'
  )
  and exists (
    select 1 from pg_catalog.pg_indexes
    where schemaname = 'public'
      and tablename = 'cash_collections'
      and indexname = 'cash_collections_rider_id_idx'
  ),
  'cash collection foreign keys have covering indexes'
);

select ok(
  has_function_privilege('authenticated', 'public.admin_customer_directory()', 'EXECUTE')
  and not has_function_privilege('anon', 'public.admin_customer_directory()', 'EXECUTE')
  and not (select prosecdef from pg_catalog.pg_proc where oid = 'public.admin_customer_directory()'::regprocedure),
  'customer directory summary is authenticated-only and runs with caller privileges'
);

select ok(
  position('auth.uid()' in pg_get_functiondef('public.admin_customer_directory()'::regprocedure)) > 0
  and position('admin_profile.role = ''admin''' in pg_get_functiondef('public.admin_customer_directory()'::regprocedure)) > 0,
  'customer directory summary explicitly verifies the authenticated administrator role'
);

select * from finish();
rollback;
