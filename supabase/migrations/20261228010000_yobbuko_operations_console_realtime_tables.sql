-- Publish admin-facing operational tables so the console can stay synchronized across sessions.
-- Supabase Realtime still applies each subscriber's SELECT privileges and RLS policies.
do $$
declare
  table_name text;
begin
  foreach table_name in array array[
    'profiles',
    'rider_profiles',
    'service_zones',
    'fare_rules',
    'financial_ledger'
  ]
  loop
    if not exists (
      select 1
      from pg_publication_tables
      where pubname = 'supabase_realtime'
        and schemaname = 'public'
        and tablename = table_name
    ) then
      execute format('alter publication supabase_realtime add table public.%I', table_name);
    end if;
  end loop;
end;
$$;
