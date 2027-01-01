

## Operations admin endpoint source audit — 2027-01-01

- Reviewed the current `supabase/functions/admin-operations/index.ts` source. The handler requires a Bearer token, validates it with Supabase Auth, and independently checks the caller's profile role before dispatching any administrative action. It does not trust a client-supplied administrator flag.
- Rider approval/suspension, cash reconciliation, nearest-rider assignment, and activation of service zones/fare rules are delegated to database RPCs. Cash reconciliation handles already-reconciled records idempotently and returns an audit warning if the audit-log insert fails; other admin actions also report audit warnings rather than silently claiming audit success.
- The request body is currently parsed with `req.json()` without an explicit byte-size limit. Because this endpoint is authenticated and admin-only, this is a hardening item rather than evidence of an unauthenticated access path. Add a streaming body-size cap and regression tests before the next Edge Function deployment; do not change production until the correct YOBBUKO Supabase project is accessible and the tests can run.
- This was a read-only source review. No Edge Function was deployed, no admin action was invoked, and no production data was changed.


## Bounded admin request-body implementation — 2027-01-01

- Added shared `readJsonObject` request parsing with a 128 KiB cap for the authenticated `admin-operations` Edge Function. It rejects oversized declared lengths before reading, enforces the same cap while streaming when Content-Length is absent or untrusted, rejects malformed JSON/non-object bodies, and uses fatal UTF-8 decoding.
- Replaced unbounded `req.json()` parsing in `admin-operations` with the bounded reader. The limit accommodates the existing maximum-size service-zone polygon input while preventing unbounded buffering.
- Added Deno tests for valid object parsing, declared and streamed oversized bodies, malformed JSON, arrays, and invalid UTF-8. Updated the Operations CI workflow to run these tests alongside the existing polygon parser tests; the existing Edge Function type-check job also covers the updated handler.
- Changes are in commits `0bc614f`, `bbcdb20`, `8dd38c5`, `f7e9bbd`, and `11a4459`. The push workflow has not yet returned a run for the latest workflow commit at the time of this note. No deployment or production function change was made; deploy only after CI passes and the correct YOBBUKO Supabase project is accessible.


## Bounded admin request-body CI confirmation — 2027-01-01

- The Operations console checks workflow [53100027938](https://github.com/Senezon/YOBBUKO/actions/runs/53100027938) completed successfully on commit `11a4459922f2b06d2478bdd21fe1d6d0eb5c5e0d`.
- Both jobs passed: Operations dependency install/security audit/build, and Deno type-checking of all YOBBUKO Edge Functions plus tests for the new bounded JSON reader and existing service-zone polygon parser.
- The authenticated `admin-operations` handler now uses a 128 KiB streamed JSON body limit; the bound accommodates the existing supported zone-polygon payload. Malformed JSON and non-object bodies are rejected. No production Edge Function deployment was made because the correct YOBBUKO Supabase project remains inaccessible through the connected account.
- The later documentation-only commit `3980da1a8438fbdd2672b3cb515af8baaadd57f8` does not alter the validated code.


## Delivery endpoint request-size hardening — 2027-01-01

Applied the shared streamed JSON-object reader to the customer dispatch, delivery PIN issuance, and delivery SMS notification endpoints, each with a 4 KiB request-body cap. This complements the existing 128 KiB administrative operations cap and prevents oversized or malformed request bodies from being fully parsed. Authentication, customer/delivery ownership checks, delivery state checks, PIN generation, and notification idempotency behavior remain unchanged. CI is running for the latest YOBBUKO commits; production Edge Functions have not been deployed because the correct Supabase project is not accessible through the current integration.
