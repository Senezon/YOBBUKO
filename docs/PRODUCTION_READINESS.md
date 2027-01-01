

## Production deployment evidence reconciliation — 2027-01-01

- Re-read the Vercel build events for production deployment `dpl_2w7aXx6oM8tV9s4YxmeonBBJHtSk`. Its build log explicitly says it cloned `github.com/Senezon/YOBBUKO`, branch `main`, commit `89fcd7e23de9148cc9dc8338aade75b31a475ff5`, then ran `npm ci --no-audit --no-fund` and `npm run build`; Vite completed successfully and Vercel marked the deployment READY.
- This build-log evidence conflicts with the current Vercel team Git-context listing, which reports the project link as `ffaraday2003/YOBBUKO`. The deployment's own Git metadata and build log identify `Senezon/YOBBUKO`; therefore the source mismatch should be treated as a Vercel connection-metadata inconsistency, not proof that the live deployment came from the legacy repository.
- The deployed commit remains `89fcd7e...`, so operations refresh fix `4a03d471...` is not in the current production deployment. Do not alter the Git link or create a replacement project based only on the conflicting team-context listing. Confirm the project owner's GitHub App/repository settings, then deploy the verified current main commit through the existing project.
- Production runtime error-cluster and error/fatal log queries for the last 24 hours returned no records. This is a log check, not an end-to-end operations workflow test.


## YOBBUKO operations production deployment — 2027-01-01

- Triggered a production deployment on the existing Vercel project `yobbuko-operations` from the organization repository `Senezon/YOBBUKO`, branch `main`, commit `53a9127a8367aff37941e96df6926f4efdc1157b`. Deployment: `dpl_Hst2cyvZB28XXnJxDcQyuTJ9zsQ2`.
- Vercel confirmed the intended GitHub source and completed `npm ci --no-audit --no-fund`, `tsc -b`, and `vite build` successfully. The deployment is READY and the existing project aliases were assigned. No custom domain was moved.
- The deployed commit includes the operations refresh-queue fix `4a03d471a6188571ecd642bfd401216062dc2f75`; this supersedes the previous statement that the fix was not yet deployed.
- Production runtime error-cluster and error/fatal log checks over the following hour returned no records. This is not a substitute for authenticated operator workflow testing.
- The deployment was created through the existing project using the verified Git source; the Vercel team-context Git-link metadata inconsistency remains a separate automatic-push continuity item and was not changed.

## Production runtime recheck — 2027-01-01 (latest)

- The existing Operations production deployment `dpl_Hst2cyvZB28XXnJxDcQyuTJ9zsQ2` remains READY. Its deployment metadata identifies `Senezon/YOBBUKO`, branch `main`, commit `53a9127a8367aff37941e96df6926f4efdc1157b`.
- Vercel runtime-error aggregation for the last 24 hours returned no reported errors. This is not proof of authenticated operator workflows, SMS delivery, rider dispatch, or backend payment reconciliation.
- No Supabase migrations or production data changes were made during this recheck. The correct YOBBUKO Supabase project remains inaccessible through the connected Supabase account, so OTP, zone/fare, and payment backend release gates remain open.
