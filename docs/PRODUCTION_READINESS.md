# YOBBUKO production readiness

**Last verified:** 2026-12-28  
**Repository:** `ffaraday2003/YOBBUKO`  
**Latest reviewed application-code commit:** `41aa8d3ac74c08bd06b4ae8c76fa81a3108d926e`

## Verified working

- Customer and rider mobile application code is present in the shared Expo app.
- The operations console includes admin OTP access, delivery and rider management, dispatch, a read-only customer directory, service-zone/fare configuration, cash reconciliation, and a read-only ledger.
- The customer directory was merged to `main` at `e356d31`; a follow-up `admin_customer_directory()` SECURITY INVOKER RPC now supplies complete delivery counts and latest-delivery dates across all customer records. The RPC migration `20261228054121_admin_customer_directory_summary` is applied and its authenticated-only grant, anon denial, fixed search path, caller privileges, and admin-role guard were verified.
- The mobile handover flow now requires the complete six-digit PIN before enabling delivery confirmation.
- Customer OTP signup errors now explain when Supabase has disabled new OTP signups.
- GitHub Operations checks passed on the latest main-branch documentation/test prerequisite commit (`7b7859a`): dependency audit, TypeScript/Vite production build, all Edge Function type checks, and polygon parser tests completed successfully.
- The latest Mobile checks run completed successfully, including dependency audit, TypeScript, Android export, iOS export, Expo compatibility, and Expo Doctor.
- The existing 14 read-only SQL security assertions passed against the live database, including RLS on all 16 application tables, guarded cash collection inserts, customer/rider RPC grants, service-role-only internal functions, and pgcrypto-qualified PIN/reference functions. Two additional read-only checks verified the new customer-directory RPC's authenticated-only execution and explicit admin-role guard. pgTAP itself is not installed in production, so the SQL test file was not executed there.
- All seven deployed YOBBUKO Edge Functions are ACTIVE at the expected versions: admin-operations 15, dispatch-delivery 8, issue-delivery-pin 9, platform-readiness 17, yobbuko-delivery-notification 5, yobbuko-notification-worker 13, yobbuko-send-sms 10.
- Dispatch-offer expiry and notification-worker cron jobs are active and scheduled every minute.
- No Twilio references remain in the repository.
- No test users, profiles, riders, active zones, active fare rules, deliveries, or cash-collection records were left in production.

## External and release blockers

### Supabase PostGIS security

The critical Security Advisor finding remains. PostGIS 3.3.7 is installed in `public`; `public.spatial_ref_sys` is owned by `supabase_admin`, has RLS disabled, and client write grants remain. Three `st_estimatedextent` overloads also retain public/anon/authenticated execute grants because their extension ownership prevents the migration role from changing their ACLs. The SQL editor cannot assume the `supabase_admin` role, and direct revocation did not change the table ACL. Seven application geography columns depend on PostGIS. Supabase Support must perform the supported non-destructive move to `extensions`. Do not drop/recreate PostGIS.

### Customer OTP signup configuration

A recent Auth log recorded HTTP 422 `otp_disabled` with the message `Signups not allowed for otp`. The new-user trigger safely creates every phone-authenticated profile with the `customer` role, but new customer onboarding requires Supabase Auth OTP signups to be enabled. This project-level Auth setting is not exposed by the available project tools, so it remains an external configuration step. Existing pre-provisioned users may still authenticate if their OTP flow is enabled.

### Orange Senegal

The Orange transactional worker and Supabase Auth SMS hook are deployed. Logs confirm `ORANGE_CLIENT_ID` and `ORANGE_CLIENT_SECRET` are missing; no real SMS send has been claimed or tested. Activation requires the Orange API subscription/approval, these credentials, an active SMS bundle, the Auth SMS hook secret and hook configuration, and Supabase OTP signups enabled. The code uses Orange's documented Senegal sender address `tel:+2210000`. A branded sender name is optional but must be whitelisted by Orange Senegal before use.

### Vercel production deployment

Both Vercel projects have been aligned to Node 22, root directory `apps/operations`, `npm ci --no-audit --no-fund`, `npm run build`, and output directory `dist`. Their environment variables contain the public Supabase URL and publishable key only.

- **`yobbuko-operations` is now deployed to production** at [yobbuko-operations.vercel.app](https://yobbuko-operations.vercel.app), deployment `dpl_B2xTKoDKVgX6wqBjvFKY2BZfnUen`, built from main commit `38f75fb`. This deployment includes the latest application-code commit `876331c`. Build logs confirm `npm ci`, `tsc -b && vite build`, and successful transformation of 1,620 modules. No runtime errors were found in the last 24 hours.
- **`yobbuko-operations-console` remains on older production commit `f189a7c`**. Its latest ready preview is from a non-main branch and was not promoted. The primary production URL above is the updated console. The old production build log reported three npm audit findings, including one critical; the current main branch lockfile and GitHub dependency audit pass are the verified replacement baseline.

The customer-directory changes are merged to `main` through `e356d31` and `41aa8d3`; GitHub build, dependency audit, Edge Function type-check, and polygon tests pass. Vercel deployment checks fail with `build-rate-limit`, and a direct deployment request returned HTTP 402 `api-deployments-free-per-day` (`more than 100` deployments; retry after 24 hours). The existing production deployment `dpl_B2xTKoDKVgX6wqBjvFKY2BZfnUen` remains healthy but is still built from `38f75fb`; it does not include the new customer directory or complete-count RPC UI. Do not promote a non-main preview or change billing automatically. The remaining duplicate console project is still stale.

### Database migration source history

The live Supabase migration history contains 84 versions, while the repository contains 16 timestamped migrations matching that history plus three bootstrap files; 68 historical live migration SQL files are not present. The recent customer-directory migration is recorded in both Supabase and the repository. See [Migration History Reconciliation](MIGRATION_HISTORY_RECONCILIATION.md). Do not run `supabase db push` against production until the migration chain is recovered or reconstructed and validated on a disposable project.

### Native app publishing

Android/iOS JavaScript exports pass, but store publishing is not complete. The Expo EAS project ID and restricted Google Maps API key/credentials are not present in the repository configuration. Do not invent or substitute these values.

## Current product limitations

- Payment is currently cash-only. No card, wallet, or mobile-money gateway is connected.
- Delivery notifications are designed around the Orange SMS queue. No separate push-notification provider is configured.
- Rider location updates are foreground/app-active based; background location tracking has not been enabled or store-tested.

## Launch data still required

The production database is intentionally empty. A real pilot still needs a provisioned administrator, verified Dakar service-zone polygon, approved fare policy, rider onboarding, and real customer/rider accounts. Historical financial-model assumptions are not live tariff settings and must not be seeded as such.

## Release decision

YOBBUKO is materially prepared at the code/backend level but is **not production-launch ready** until the PostGIS security issue, customer OTP signup configuration, Orange activation, live operations data, and pilot onboarding/configuration are resolved. The existing Vercel production deployment is healthy, but the latest customer-directory improvements remain blocked from release by the team's daily deployment limit. Native store publishing is a separate release milestone.
