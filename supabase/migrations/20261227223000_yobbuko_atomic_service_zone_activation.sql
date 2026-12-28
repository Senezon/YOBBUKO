-- Serialize service-zone activation with fare-rule activation.
-- A zone cannot be enabled without a valid WGS84 polygon. Deactivation also
-- retires active fare rules so the database cannot retain an active tariff
-- attached to an inactive zone.
begin;

create or replace function public.admin_set_service_zone_active(
  p_zone_id uuid,
  p_is_active boolean
)
returns boolean
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_zone public.service_zones;
begin
  if auth.role() is distinct from 'service_role' then
    raise exception 'Service role required';
  end if;
  if p_zone_id is null or p_is_active is null then
    raise exception 'A zone ID and active state are required';
  end if;

  select * into v_zone
    from public.service_zones
   where id = p_zone_id
   for update;

  if not found then
    raise exception 'Service zone not found';
  end if;

  if p_is_active then
    if v_zone.boundary is null
       or public.st_isempty(v_zone.boundary::public.geometry)
       or not public.st_isvalid(v_zone.boundary::public.geometry)
       or public.st_srid(v_zone.boundary::public.geometry) <> 4326
       or public.geometrytype(v_zone.boundary::public.geometry) not in ('POLYGON', 'MULTIPOLYGON') then
      raise exception 'A valid geographic boundary is required';
    end if;
  else
    update public.fare_rules
       set is_active = false,
           effective_until = coalesce(effective_until, now())
     where zone_id = p_zone_id
       and is_active = true;
  end if;

  update public.service_zones
     set is_active = p_is_active
   where id = p_zone_id;

  return true;
end;
$function$;

revoke all on function public.admin_set_service_zone_active(uuid, boolean)
  from public, anon, authenticated;
grant execute on function public.admin_set_service_zone_active(uuid, boolean)
  to service_role;

commit;
