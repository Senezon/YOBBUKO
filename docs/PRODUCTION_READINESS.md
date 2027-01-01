

## Production deployment evidence reconciliation — 2027-01-01

- Re-read the Vercel build events for production deployment `dpl_2w7aXx6oM8tV9s4YxmeonBBJHtSk`. Its build log explicitly says it cloned `github.com/Senezon/YOBBUKO`, branch `main`, commit `89fcd7e23de9148cc9dc8338aade75b31a475ff5`, then ran `npm ci --no-audit --no-fund` and `npm run build`; Vite completed successfully and Vercel marked the deployment READY.
- This build-log evidence conflicts with the current Vercel team Git-context listing, which reports the project link as `ffaraday2003/YOBBUKO`. The deployment's own Git metadata and build log identify `Senezon/YOBBUKO`; therefore the source mismatch should be treated as a Vercel connection-metadata inconsistency, not proof that the live deployment came from the legacy repository.
- The deployed commit remains `89fcd7e...`, so operations refresh fix `4a03d471...` is not in the current production deployment. Do not alter the Git link or create a replacement project based only on the conflicting team-context listing. Confirm the project owner's GitHub App/repository settings, then deploy the verified current main commit through the existing project.
- Production runtime error-cluster and error/fatal log queries for the last 24 hours returned no records. This is a log check, not an end-to-end operations workflow test.
