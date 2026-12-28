begin;

drop policy if exists "assigned riders can record cash after delivery" on public.cash_collections;
create policy "assigned riders can record cash after delivery"
  on public.cash_collections
  for insert
  to authenticated
  with check (
    rider_id = (select auth.uid())
    and exists (
      select 1
        from public.deliveries d
       where d.id = cash_collections.delivery_id
         and d.rider_id = (select auth.uid())
         and d.status::text = 'delivered'
         and d.payment_method = 'cash'
         and d.quoted_fare_xof = cash_collections.amount_xof
    )
  );

grant insert on table public.cash_collections to authenticated;

create or replace function public.record_cash_collection(p_delivery_id uuid)
returns jsonb
language plpgsql
security invoker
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
   where id = p_delivery_id;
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
     where delivery_id = v_delivery.id;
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

commit;