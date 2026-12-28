begin;

alter table public.deliveries
  add column if not exists payment_method text not null default 'cash';

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'deliveries_payment_method_check'
      and conrelid = 'public.deliveries'::regclass
  ) then
    alter table public.deliveries
      add constraint deliveries_payment_method_check
      check (payment_method in ('cash','wave','orange_money'));
  end if;
end;
$$;

create table if not exists public.cash_collections (
  id uuid primary key default gen_random_uuid(),
  delivery_id uuid not null unique references public.deliveries(id) on delete restrict,
  rider_id uuid not null references public.profiles(id) on delete restrict,
  amount_xof bigint not null check (amount_xof > 0),
  status text not null default 'pending_handover'
    check (status in ('pending_handover','reconciled')),
  collected_at timestamptz not null default now(),
  reconciled_at timestamptz,
  reconciled_by uuid references public.profiles(id) on delete restrict,
  reconciliation_note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint cash_collections_reconciliation_state_check check (
    (status = 'pending_handover' and reconciled_at is null and reconciled_by is null)
    or (status = 'reconciled' and reconciled_at is not null and reconciled_by is not null)
  )
);

create index if not exists cash_collections_status_collected_idx
  on public.cash_collections(status, collected_at desc);

alter table public.cash_collections enable row level security;
revoke all on table public.cash_collections from anon;
grant select on table public.cash_collections to authenticated, service_role;

drop policy if exists "participants and admins can read cash collections" on public.cash_collections;
create policy "participants and admins can read cash collections"
  on public.cash_collections
  for select
  to authenticated
  using (
    rider_id = (select auth.uid())
    or exists (
      select 1 from public.deliveries d
      where d.id = cash_collections.delivery_id
        and d.customer_id = (select auth.uid())
    )
    or (select private.is_yobbuko_admin())
  );

create or replace function public.record_cash_collection(p_delivery_id uuid)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_uid uuid := auth.uid();
  v_delivery public.deliveries;
  v_collection public.cash_collections;
  v_already_recorded boolean := false;
begin
  if v_uid is null then
    raise exception 'Authentication required';
  end if;
  select * into v_delivery
    from public.deliveries
   where id = p_delivery_id
   for update;
  if not found or v_delivery.rider_id is distinct from v_uid then
    raise exception 'Delivery is not assigned to this rider';
  end if;
  if v_delivery.status::text <> 'delivered' then
    raise exception 'Recipient OTP confirmation is required before recording cash collection';
  end if;
  if v_delivery.payment_method <> 'cash' then
    raise exception 'Cash collection is not required for this payment method';
  end if;
  if v_delivery.quoted_fare_xof < 1 then
    raise exception 'Delivery amount is invalid';
  end if;
  insert into public.cash_collections(delivery_id, rider_id, amount_xof)
  values (v_delivery.id, v_uid, v_delivery.quoted_fare_xof)
  on conflict (delivery_id) do nothing
  returning * into v_collection;
  if not found then
    v_already_recorded := true;
    select * into v_collection
      from public.cash_collections
     where delivery_id = v_delivery.id
     for update;
  end if;
  if not found or v_collection.rider_id is distinct from v_uid
     or v_collection.amount_xof <> v_delivery.quoted_fare_xof then
    raise exception 'Cash collection record conflicts with this delivery';
  end if;
  return jsonb_build_object(
    'ok', true,
    'collection_id', v_collection.id,
    'status', v_collection.status,
    'amount_xof', v_collection.amount_xof,
    'collected_at', v_collection.collected_at,
    'already_recorded', v_already_recorded
  );
end;
$function$;

revoke all on function public.record_cash_collection(uuid) from public, anon;
grant execute on function public.record_cash_collection(uuid) to authenticated;

create or replace function public.admin_reconcile_cash_collection(
  p_cash_collection_id uuid,
  p_admin_id uuid,
  p_note text default null
)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_collection public.cash_collections;
begin
  if auth.role() is distinct from 'service_role' then
    raise exception 'Service role required';
  end if;
  if p_admin_id is null or not exists (
    select 1 from public.profiles p
    where p.id = p_admin_id and p.role = 'admin'
  ) then
    raise exception 'Administrator access required';
  end if;
  select * into v_collection
    from public.cash_collections
   where id = p_cash_collection_id
   for update;
  if not found then
    raise exception 'Cash collection not found';
  end if;
  if v_collection.status = 'reconciled' then
    return jsonb_build_object(
      'ok', true,
      'already_reconciled', true,
      'collection_id', v_collection.id,
      'status', v_collection.status
    );
  end if;
  if v_collection.status <> 'pending_handover' then
    raise exception 'Cash collection is not awaiting handover';
  end if;
  update public.cash_collections
     set status = 'reconciled',
         reconciled_at = now(),
         reconciled_by = p_admin_id,
         reconciliation_note = nullif(left(btrim(coalesce(p_note,'')),500),''),
         updated_at = now()
   where id = p_cash_collection_id
  returning * into v_collection;
  return jsonb_build_object(
    'ok', true,
    'already_reconciled', false,
    'collection_id', v_collection.id,
    'status', v_collection.status,
    'amount_xof', v_collection.amount_xof,
    'reconciled_at', v_collection.reconciled_at
  );
end;
$function$;

revoke all on function public.admin_reconcile_cash_collection(uuid, uuid, text)
  from public, anon, authenticated;
grant execute on function public.admin_reconcile_cash_collection(uuid, uuid, text)
  to service_role;

commit;