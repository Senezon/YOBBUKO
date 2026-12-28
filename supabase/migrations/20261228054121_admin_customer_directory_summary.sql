-- YOBBUKO: complete customer delivery summary for the admin directory.
-- Runs as the authenticated caller and relies on the existing admin RLS policies.
begin;

create or replace function public.admin_customer_directory()
returns table (
  customer_id uuid,
  full_name text,
  phone_e164 text,
  delivery_count bigint,
  completed_delivery_count bigint,
  last_delivery_at timestamptz
)
language sql
stable
security invoker
set search_path = ''
as $function$
  select
    p.id,
    p.full_name,
    p.phone_e164,
    count(d.id)::bigint,
    count(d.id) filter (where d.status = 'delivered')::bigint,
    max(d.created_at)
  from public.profiles as p
  left join public.deliveries as d on d.customer_id = p.id
  where p.role = 'customer'
    and exists (
      select 1
      from public.profiles as admin_profile
      where admin_profile.id = (select auth.uid())
        and admin_profile.role = 'admin'
    )
  group by p.id, p.full_name, p.phone_e164
  order by p.full_name, p.id;
$function$;

revoke all on function public.admin_customer_directory() from public, anon;
grant execute on function public.admin_customer_directory() to authenticated;

commit;
