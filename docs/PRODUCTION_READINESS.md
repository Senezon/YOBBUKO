# YOBBUKO production readiness

**Last verified:** 2026-12-28 (updated after latest production/security verification)  
**Repository:** `ffaraday2003/YOBBUKO`  
**Latest reviewed application-code commit:** `1e0e34f48c9ae0209c48ee02b02c86ee512dc817`

## Verified working

- Customer and rider mobile application code is present in the shared Expo app.
- The operations console includes admin OTP access, delivery and rider management, dispatch, a read-only customer directory, service-zone/fare configuration, cash reconciliation, and a read-only ledger.
- The customer directory was merged to `main` at `e356d31`; a follow-up `admin_customer_directory()` SECURITY INVOKER RPC now supplies complete delivery counts and latest-delivery dates across all customer records. The RPC migration `20261228054121_admin_customer_directory_summary` is applied and its authenticated-only grant, anon denial, fixed search path, caller privileges, and admin-role guard were verified.
- The mobile handover flow now requires the complete six-digit PIN before enabling delivery confirmation.
- Customer OTP signup errors now explain when Supabase has disabled new OTP signups.
- GitHub Operations checks passed on the latest main-branch documentation/test prerequisite commit (`7b7859a`): dependency audit, TypeScript/Vite production build, all Edge Function type checks, and polygon parser tests completed successfully.
- Mobile CI run 334 completed successfully on 2026-12-28: clean npm install, high-severity dependency audit, TypeScript, Android export, iOS export, Expo compatibility, and Expo Doctor all passed. The first mobile CI run had failed before the direct expo-asset dependency was added; the current manifest and lockfile include expo-asset and the complete check suite now passes.
- The existing 14 read-only SQL security assertions passed against the live database, including RLS on all 16 application tables, guarded cash collection inserts, customer/rider RPC grants, service-role-only internal functions, and pgcrypto-qualified PIN/reference functions. Two additional read-only checks verified the new customer-directory RPC's authenticated-only execution and explicit admin-role guard. pgTAP itself is not installed in production, so the SQL test file was not executed there.
- All seven deployed YOBBUKO Edge Functions are ACTIVE at the expected versions: admin-operations 15, dispatch-delivery 8, issue-delivery-pin 9, platform-readiness 17, yobbuko-delivery-notification 5, yobbuko-notification-worker 13, yobbuko-send-sms 10.
- Dispatch-offer expiry and notification-worker cron jobs are active and scheduled every minute.
- No Twilio references remain in the repository.
- No test users, profiles, riders, active zones, active fare rules, deliveries, or cash-collection records were left in production.

## External and release blockers

### Supabase PostGIS security

The critical Security Advisor finding remains. PostGIS 3.3.7 is installed in `public`; `public.spatial_ref_sys` is owned by `supabase_admin`, has RLS disabled, and anon/authenticated retain SELECT and write grants. Three `st_estimatedextent` overloads retain PUBLIC/anon/authenticated EXECUTE grants. A further permission-revocation attempt was accepted by the SQL editor but verification showed no ACL changes; the session is `postgres`, not a member of `supabase_admin`. Seven application geography columns depend on PostGIS. Supabase Support must perform the supported non-destructive remediation (ownership/ACL and extension placement). Do not drop/recreate PostGIS or attempt unsupported role escalation.

### Customer OTP signup configuration

A recent Auth log recorded HTTP 422 `otp_disabled` with the message `Signups not allowed for otp`. The new-user trigger safely creates every phone-authenticated profile with the `customer` role, but new customer onboarding requires Supabase Auth OTP signups to be enabled. This project-level Auth setting is not exposed by the available project tools, so it remains an external configuration step. Existing pre-provisioned users may still authenticate if their OTP flow is enabled.

### Orange Senegal

The Orange transactional worker and Supabase Auth SMS hook are deployed. Logs confirm `ORANGE_CLIENT_ID` and `ORANGE_CLIENT_SECRET` are missing; no real SMS send has been claimed or tested. Activation requires the Orange API subscription/approval, these credentials, an active SMS bundle, the Auth SMS hook secret and hook configuration, and Supabase OTP signups enabled. The code uses Orange's documented Senegal sender address `tel:+2210000`. A branded sender name is optional but must be whitelisted by Orange Senegal before use.

### Vercel production deployment

Both Vercel projects have been aligned to Node 22, root directory `apps/operations`, `npm ci --no-audit --no-fund`, `npm run build`, and output directory `dist`. Their environment variables contain the public Supabase URL and publishable key only.

- **`yobbuko-operations` is deployed to production** at [yobbuko-operations.vercel.app](https://yobbuko-operations.vercel.app). The latest production deployment is `dpl_6ubVyxKx7oQ2UeQ4BmGpFqeH238i`, READY, built from documentation commit `b8dd2febf96cea6bd66e2fb8e82f366de4d5e248`; the immediately preceding application deployment `dpl_2jCyum7QZVsnokJGo5omBE7tAuSv` is READY from application commit `1e0e34f48c9ae0209c48ee02b02c86ee512dc817`. Mobile CI run 334 succeeded on that application commit. Vercel runtime-error query for the last 24 hours returned no errors.
- **`yobbuko-operations-console` remains on older production commit `f189a7c`**. Its latest ready preview is from a non-main branch and was not promoted. The primary production URL above is the updated console. The old production build log reported three npm audit findings, including one critical; the current main branch lockfile and GitHub dependency audit pass are the verified replacement baseline.

The customer-directory changes are merged to `main` through `e356d31` and `41aa8d3`; the current primary production deployment includes them. Operations console CI run 198 passed, and mobile CI run 334 passed. The latest primary operations production deployment is READY. A separate older duplicate console project remains stale; the primary production URL above is the authoritative console. No billing change was made.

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


## Verification addendum — 2026-12-28 (latest session)

The following results supersede earlier deployment/function-version references above:

- Main-branch application commit `f7631a955dc8ad14bec38a6e490e92d064c022ba` is deployed to the primary Vercel production project. Deployment `dpl_13xrwoepLLePoAZWSqtnvwU5MqiD` is **READY** (production target).
- All seven Supabase Edge Functions are ACTIVE. Current versions: `admin-operations` 15, `dispatch-delivery` 8, `issue-delivery-pin` 9, `platform-readiness` 17, `yobbuko-delivery-notification` 5, `yobbuko-notification-worker` **14**, and `yobbuko-send-sms` 10.
- The notification worker now retries notification-state finalization and verifies persisted state after a successful send. The corresponding main-branch PR was merged; its CI passed.
- Vercel runtime-error query for the latest 24 hours returned no errors.
- Latest Supabase security advisor still reports the critical `public.spatial_ref_sys` RLS finding and three public PostGIS `st_estimatedextent` SECURITY DEFINER overloads. The documented Supabase Support dependency remains unresolved; no unsupported privilege or destructive extension changes were made.
- No Orange SMS delivery was verified; credentials/sender approval remain outstanding. Customer OTP signups remain disabled pending supported Supabase Auth configuration.


## Verification addendum — 2026-12-31 (portfolio follow-up)

- Primary operations console production deployment `dpl_2w7aXx6oM8tV9s4YxmeonBBJHtSk` is READY on main commit `89fcd7e23de9148cc9dc8338aade75b31a475ff`; its Operations console checks run `52868146768` passed. Customer website deployment `dpl_6GiVof4mRwVtUt3F9ukeyXrBi3ab` is READY with the registered `yobbukosn.com` domain.
- Draft PR #1 (mobile MVP) and draft PR #9 (Orange SMS delivery receipt callback) remain open and intentionally unmerged. Their documented dependencies still include the correct YOBBUKO Supabase project access, Orange API credentials/sender approval, Expo EAS authorization/Google Maps key, and full device/backend validation.
- No SMS, customer OTP signup, payment gateway, native store build or live delivery launch was activated during this review. Passenger transportation remains outside the initial delivery-only scope.


## Verification addendum — 2026-12-31 follow-up

- Current main commit: `1e47441a581ad05445149de0e1e418215080c985`. The latest customer website production deployment `dpl_6GiVof4mRwVtUt3F9ukeyXrBi3ab` is READY and the project has `yobbukosn.com` and `www.yobbukosn.com` attached. This is the customer-facing website deployment, not proof that the operations console or mobile apps were redeployed.
- Draft PR #1 (mobile MVP) and draft PR #14 (Orange delivery receipt callback) remain open and intentionally unmerged. PR #14's two dedicated checks passed. Its callback migration must not be deployed until the actual `delivery_sms_notifications` schema in YOBBUKO project `ykzaibnvikdmmjjbcopu` is verified.
- Current PR #14 replaces the earlier receipt-callback PR #9. Use PR #14 as the current review target; PR #9 is superseded.
- Vercel runtime-error review for the last seven days returned no runtime errors.
- The live YOBBUKO Supabase project remains unavailable through the connected Supabase integration. The documented PostGIS and pg_net support remediation, OTP signup configuration, Orange credentials/sender approval, service-zone geometry, fare rules, pilot rider onboarding, and device/EAS validation remain release gates.
- No live SMS, customer OTP activation, payment activation, production database migration, native store build, or live delivery launch is claimed. Passenger transport remains outside Phase 1.

## Public website smoke check — 2026-12-31

- Fetched the customer-facing production URL `https://yobbukosn.com`: HTTP 200, French document language, expected Yobbuko page title, and HSTS response header `max-age=63072000`.
- This confirms the public landing page is serving over HTTPS with HSTS. It does not certify native app availability, mobile API lifecycle, database readiness, or live delivery operations.

## CI and release-gate recheck — 2026-12-31

- Rechecked PR #14 head `6e768531a707ea48871cba21cbcf132d72797583`: operations-console checks (run 52897674067) and Orange receipt callback checks (run 52897660104) both completed successfully.
- PR #14 remains draft and unmerged. The callback migration still depends on verification of the live `delivery_sms_notifications` schema in the YOBBUKO Supabase project; successful CI does not validate that remote schema or authorize deployment.
- Rechecked the mobile MVP PR #1: its existing CI run 52169458958 completed successfully, but the PR remains draft. The launch-readiness dashboard still reports unconfigured live pilot data and operational dependencies; CI success is not launch approval.

## Verification addendum — 2026-12-31 continuation

- Main-branch commit `f05f93a56d2170da9ca2d765f3a37aaf475d75b3` ("build: add internal iOS preview profile (#16)") passed the latest mobile CI run #363 (run ID `52915876780`). This is a CI result; it is not an installable TestFlight or Android pilot release.
- The current Orange receipt callback replacement is draft PR #14: [Add hardened Orange SMS delivery receipt callback](https://github.com/Senezon/YOBBUKO/pull/14). Its dedicated callback contract and Deno type-check workflow completed successfully. The PR remains intentionally unmerged because the live `delivery_sms_notifications` schema and access to the exact YOBBUKO Supabase project have not been verified.
- PR #14's callback validates the provider resource reference against a sent notification and checks the reported recipient against the linked delivery before writing to its service-role-only receipt ledger. These are source-level safeguards, not evidence of a live Orange callback test.
- The older mobile MVP PR #1 remains a separate, conflict-prone draft and has not been merged. Do not merge it over newer main-branch work; reconcile its remaining unique changes file by file first.
- No YOBBUKO production database migration, Orange SMS activation, customer OTP signup activation, payment activation, or native app store release was performed in this continuation. The existing external release gates above remain in force.


## Latest CI and deployment recheck — 2026-12-31

- Main-branch mobile change PR #17 (separate Android/iOS Google Maps SDK key configuration) is merged; mobile checks passed on main commit `223494757c4d446e9d37071b1ff6ad16e3f504d5` (run [52922926215](https://github.com/Senezon/YOBBUKO/actions/runs/52922926215)). This validates the source/build configuration checks, not the presence of valid restricted keys in EAS or a signed device build.
- The Orange SMS receipt callback draft PR #14 head `b359a9d0` passed its dedicated callback checks and operations-console checks (runs [52922830151](https://github.com/Senezon/YOBBUKO/actions/runs/52922830151) and [52922830161](https://github.com/Senezon/YOBBUKO/actions/runs/52922830161)). It remains draft and unmerged pending verification of the exact YOBBUKO Supabase project and live notification-table schema, plus Orange sender/credential approval.
- The mobile MVP draft PR #1 remains open and is not mergeable against current main. Do not force-merge it; reconcile its customer/rider app, operations console, migrations and function changes against the newer main branch and validate on a disposable backend first.
- Latest observed customer website production deployment `dpl_HgFUbrh9AcaXaXrxw9qxqGcCRfyC` is READY on main commit `3b439c6c74399b174ecf5ba5c84f3e58596c2009`. It predates the latest main mobile Maps-key commit; no new website deployment is needed solely for native mobile configuration.
- The connected Supabase integration still exposes only Senezon, not YOBBUKO. No YOBBUKO production migration, Orange SMS activation, OTP activation, EAS device build, or live delivery test is claimed.


## Production runtime recheck — 2026-12-31

- The latest observed customer website production deployment dpl_HgFUbrh9AcaXaXrxw9qxqGcCRfyC is READY. The Vercel runtime-error query returned no reported error clusters in the last 24 hours.
- This is a public website/runtime observation only. It does not change the existing release gates: correct YOBBUKO Supabase access and schema validation, Orange sender/credential approval, EAS configuration and signed device testing, approved service-zone geometry, and controlled pilot operations.


## Production recheck — 2026-12-31 (latest)

- Vercel production deployment `dpl_HgFUbrh9AcaXaXrxw9qxqGcCRfyC` is READY. The project domains `yobbukosn.com` and `www.yobbukosn.com` are both verified; the www host redirects to the apex with HTTP 301.
- Vercel runtime-error review for the last 24 hours returned no reported runtime errors.
- Main-branch mobile checks run [52922926215](https://github.com/Senezon/YOBBUKO/actions/runs/52922926215) passed on commit `223494757c4d446e9d37071b1ff6ad16e3f504d5`. The Orange receipt callback checks on draft PR #14 also passed, but the PR remains unmerged pending the correct Supabase schema and Orange activation.
- These checks confirm hosted deployment health and source checks only. They do not establish live OTP/SMS, active delivery zones, payment processing, native device builds, or pilot readiness.


## Vercel Git source audit — 2026-12-31

The connected Vercel team Git context currently lists two YOBBUKO operations projects linked to `ffaraday2003/YOBBUKO`; it does not list the customer website project `yobbuko-website` or a link to the current organization repository `Senezon/YOBBUKO`. This means the verified customer website deployment must not be assumed to auto-deploy from the current organization repository. The Vercel connector has no safe in-place action exposed here to replace the Git repository on an existing project. Do not create a duplicate project or move production aliases as a workaround. The existing production project/repository link must be reconciled in Vercel with the project owner before enabling automated deployments.

## Verification addendum — 2026-12-31 (latest repository and deployment audit)

- Customer website production deployment `dpl_HgFUbrh9AcaXaXrxw9qxqGcCRfyC` is READY and built from main commit `3b439c6c74399b174ecf5ba5c84f3e58596c2009` (Orange worker sender-readiness fix). The project has verified `yobbukosn.com` and `www.yobbukosn.com`; the www hostname redirects to the apex using HTTP 301.
- Mobile checks passed on main commit `223494757c4d446e9d37071b1ff6ad16e3f504d5` (workflow run `52922926215`). Separate restricted Android/iOS Google Maps key configuration and an internal iOS preview build profile are merged.
- Draft PR #14 is the active Orange delivery-receipt callback review. Its dedicated receipt callback and operations checks passed; it remains unmerged until the actual production `delivery_sms_notifications` schema and provider callback authentication/credentials are verified against the correct YOBBUKO Supabase project.
- Draft PR #1 remains non-mergeable (`dirty`, 225 commits, 56 changed files at the latest API read). Do not force-merge it. Reconcile its mobile app and migrations file-by-file against current main before reopening review.
- The mobile app README confirms the current feature boundary: foreground-only rider location sharing, no background location permission, cash collection pending physical admin reconciliation, and no enabled mobile-money gateway. Phone OTP, configured Dakar service-zone geometry/fare rules, live payment, SMS provider credentials, and full device testing remain blockers.
- Passenger transport remains deferred; the initial launch is delivery-only.
- Vercel Git deployment context still does not show the customer website project linked to the current `Senezon/YOBBUKO` source repository. The production deployment is READY, but this mismatch remains a source-of-truth/automatic-deployment risk and must be reconciled without creating a duplicate project or moving production aliases.

## Source-control verification correction — 2026-12-31

A fresh Vercel production deployment detail check now exposes Git metadata for the customer website: deployment `dpl_HgFUbrh9AcaXaXrxw9qxqGcCRfyC` is READY, target production, branch `main`, repository `Senezon/YOBBUKO`, commit `3b439c6c74399b174ecf5ba5c84f3e58596c2009`. This supersedes the earlier portfolio note that the current source repository was not visible in the deployment metadata. The production deployment is demonstrably built from the Senezon organization repository; no project relink or domain movement is needed based on the earlier incomplete context audit.


## Production recheck — 2027-01-01

- The primary operations production deployment `dpl_2w7aXx6oM8tV9s4YxmeonBBJHtSk` is READY and identifies GitHub source `Senezon/YOBBUKO`, branch `main`, commit `89fcd7e23de9148cc9dc8338aade75b31a475ff5` (brand theme and favicon update).
- The most recent repository commit `5f85cf328b8d32d46e11a576808f366baf2cbf00` is documentation-only and corrects the earlier production Git-source audit. It does not require an application redeploy.
- Existing launch blockers remain unchanged: production Supabase project access, supported PostGIS security remediation, customer OTP signup configuration, Orange Senegal credentials/subscription and controlled SMS tests. Do not run the unreconciled migration chain against production.


## Operations refresh fix verification — 2027-01-01

- Operations-console commit `4a03d471a6188571ecd642bfd401216062dc2f75` queues one follow-up data refresh when Realtime or the periodic fallback requests a refresh during an in-flight load, preventing that update from being silently dropped.
- GitHub Actions run [53095722273](https://github.com/Senezon/YOBBUKO/actions/runs/53095722273) completed successfully: operations dependency audit and production build passed; all Edge Functions type-checked; service-zone polygon parser tests passed.
- The latest Vercel production deployment observed during this check is still `dpl_2w7aXx6oM8tV9s4YxmeonBBJHtSk`, built from older commit `89fcd7e23de9148cc9dc8338aade75b31a475ff5`. The new fix is therefore CI-verified but **not yet verified as deployed**. Confirm Vercel Git deployment continuity before treating it as live.


## Vercel Git integration recheck — 2027-01-01

- The current Vercel team Git context reports the production project `yobbuko-operations` (`prj_dMXhgXe4gYnzLBGN2d1ZdExEElP8`) linked to `ffaraday2003/YOBBUKO`, not the current source-of-truth repository `Senezon/YOBBUKO`.
- The latest production deployment remains READY from commit `89fcd7e23de9148cc9dc8338aade75b31a475ff5`; the newer refresh-queue fix is CI-verified but not present in that deployment.
- Do not create a duplicate project or change production aliases as a shortcut. Reconcile the existing project’s GitHub App/repository connection with the Vercel project owner, then verify a deployment from `Senezon/YOBBUKO` before considering the fix live.
