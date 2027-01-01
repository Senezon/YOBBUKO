-- Orange SMS delivery receipts: isolated, server-only receipt ledger.
create table if not exists public.orange_sms_delivery_receipts (
  id uuid primary key default gen_random_uuid(),
  resource_id text not null,
  recipient_phone text not null,
  delivery_status text not null check (delivery_status in (
    'DeliveredToNetwork',
    'DeliveryUncertain',
    'DeliveryImpossible',
    'MessageWaiting',
    'DeliveredToTerminal'
  )),
  received_at timestamptz not null default now(),
  payload jsonb not null default '{}'::jsonb,
  constraint orange_sms_delivery_receipts_resource_status_key unique (resource_id, delivery_status)
);

create index if not exists orange_sms_delivery_receipts_received_at_idx
  on public.orange_sms_delivery_receipts (received_at desc);

alter table public.orange_sms_delivery_receipts enable row level security;
revoke all on table public.orange_sms_delivery_receipts from public, anon, authenticated;
grant all on table public.orange_sms_delivery_receipts to service_role;
