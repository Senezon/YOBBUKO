# YOBBUKO Supabase Edge Functions

These sources are maintained alongside the active YOBBUKO Supabase project. Deployed versions below were verified on 28 December 2026; update this table whenever a function is deployed.

| Function | Deployed version | JWT verification | Purpose |
|---|---:|---|---|
| `admin-operations` | 15 | Required | Admin-only rider, dispatch, service-zone and fare-rule actions |
| `dispatch-delivery` | 8 | Required | Server-side dispatch and rider assignment |
| `issue-delivery-pin` | 9 | Required | Customer handover PIN issuance and optional Orange SMS, including after rider pickup |
| `platform-readiness` | 17 | Required | Authenticated platform configuration/readiness checks |
| `yobbuko-delivery-notification` | 5 | Required | Delivery notification processing |
| `yobbuko-notification-worker` | 13 | Disabled; internal secret required | Scheduled notification worker |
| `yobbuko-send-sms` | 10 | Disabled; internal hook secret required | Supabase Auth Send SMS Hook / Orange SMS gateway |

## Required project secrets

Configure secrets in the Supabase Edge Function secrets manager. Never commit values or put service-role credentials in Vite/Expo public environment variables.

- `SUPABASE_URL`
- `SUPABASE_ANON_KEY` (used by functions that call user-scoped RPCs)
- `SUPABASE_SERVICE_ROLE_KEY` (server-side only)
- `ORANGE_CLIENT_ID`
- `ORANGE_CLIENT_SECRET`
- `SEND_SMS_HOOK_SECRET` (must match the Auth Send SMS Hook configuration)
- `YOBBUKO_NOTIFICATION_SCHEDULER_ENABLED` (explicit scheduler feature flag)


## Optional Orange Senegal settings

- `ORANGE_SMS_SENDER_ADDRESS` defaults to Orange's documented Senegal country sender number, `tel:+2210000`. Set an override only if Orange confirms a different sender address for this subscription.
- `ORANGE_SMS_SENDER_NAME` is optional. Set it only after Orange has approved/whitelisted the sender name (maximum 11 alphanumeric characters or spaces).
- Before activation, the SMS Senegal API subscription must be approved by Orange's local team and the account must have an active SMS bundle.

## Security notes

- `admin-operations` verifies the bearer token with Supabase Auth, then checks that the matching `profiles.role` is `admin` before any privileged operation.
- `yobbuko-notification-worker` and `yobbuko-send-sms` intentionally disable platform JWT verification because they authenticate using a separate high-entropy internal secret. Keep that application-level verification enabled and rotate secrets deliberately.
- The service-role key must remain server-side. Mobile and browser apps use only the publishable/anon key and RLS.
- Do not test real SMS sends with customer numbers without explicit authorization. Use a controlled test recipient and confirm Orange billing/limits first.

### Atomic fare-rule activation

The admin fare-rule status action calls `public.admin_set_fare_rule_active` as a single database transaction. The function locks the service-zone row, confirms its boundary is active, closes the previous rule and activates the selected rule atomically. A partial unique index guarantees at most one active rule per zone, including concurrent administrator requests. The function is `SECURITY INVOKER` and executable only by `service_role`; the Edge Function verifies the administrator's bearer token and profile role before calling it.


### Customer delivery handover PIN

The customer can request or refresh a six-digit handover PIN while the delivery is assigned, accepted, or picked up. The Edge Function verifies the signed-in customer owns the delivery, derives the PIN from a keyed HMAC, and calls the service-role-only `set_delivery_pin` RPC. The database stores only a bcrypt hash and expiry. Repeated requests for the same delivery are idempotent while the PIN remains valid. The customer app displays the PIN if SMS is unavailable; never expose it to the rider before handover.
