-- Allow the customer to issue or refresh the handover PIN after rider pickup.
-- The PIN remains customer-owned and is verified by the rider at drop-off.
begin;

create or replace function public.set_delivery_pin(
  p_delivery_id uuid,
  p_pin text
)
returns boolean
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_delivery public.deliveries;
begin
  if p_delivery_id is null or p_pin is null or p_pin !~ '^[0-9]{6}$' then
    raise exception 'A delivery and six-digit PIN are required';
  end if;

  select * into v_delivery
  from public.deliveries
  where id = p_delivery_id
  for update;

  if not found or v_delivery.status not in ('assigned', 'accepted', 'picked_up') then
    return false;
  end if;

  -- Idempotent retry: accept the same code while the existing PIN is valid.
  if v_delivery.pin_issued_at is not null
     and v_delivery.pin_expires_at > now()
     and v_delivery.pin_hash is not null then
    return extensions.crypt(p_pin, v_delivery.pin_hash) = v_delivery.pin_hash;
  end if;

  -- An expired PIN can be refreshed while the delivery is still active.
  update public.deliveries
  set pin_hash = extensions.crypt(p_pin, extensions.gen_salt('bf')),
      pin_expires_at = now() + interval '30 minutes',
      pin_issued_at = now(),
      pin_attempts = 0
  where id = p_delivery_id
    and status in ('assigned', 'accepted', 'picked_up');

  return found;
end;
$function$;

revoke all on function public.set_delivery_pin(uuid, text) from public, anon;
grant execute on function public.set_delivery_pin(uuid, text) to service_role;

commit;
