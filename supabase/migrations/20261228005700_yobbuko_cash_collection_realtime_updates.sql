-- Keep rider cash-handover status synchronized in the mobile app after admin reconciliation.
do $$
begin
  if not exists (
    select 1
    from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'cash_collections'
  ) then
    alter publication supabase_realtime add table public.cash_collections;
  end if;
end;
$$;
