

## Operations admin endpoint source audit — 2027-01-01

- Reviewed the current `supabase/functions/admin-operations/index.ts` source. The handler requires a Bearer token, validates it with Supabase Auth, and independently checks the caller's profile role before dispatching any administrative action. It does not trust a client-supplied administrator flag.
- Rider approval/suspension, cash reconciliation, nearest-rider assignment, and activation of service zones/fare rules are delegated to database RPCs. Cash reconciliation handles already-reconciled records idempotently and returns an audit warning if the audit-log insert fails; other admin actions also report audit warnings rather than silently claiming audit success.
- The request body is currently parsed with `req.json()` without an explicit byte-size limit. Because this endpoint is authenticated and admin-only, this is a hardening item rather than evidence of an unauthenticated access path. Add a streaming body-size cap and regression tests before the next Edge Function deployment; do not change production until the correct YOBBUKO Supabase project is accessible and the tests can run.
- This was a read-only source review. No Edge Function was deployed, no admin action was invoked, and no production data was changed.
