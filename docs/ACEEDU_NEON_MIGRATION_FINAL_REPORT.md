# AceEdu Neon Migration Final Report

## Status

**NEON DATABASE AND PRIVATE STORAGE READY — HOSTING DEPLOYMENT PENDING**

Local checkout: branch `main`, commit
`9ff41a46dcd4a099a570d225c690307c8fbd291e`. The migration changes listed
below are uncommitted. On the existing non-default Neon branch, I applied all
30 generated migrations and verified the target schema and ledger directly
through the Neon connector. This is staging-branch schema work only; no
production Supabase database, production traffic, or production data was
accessed or changed.

Verified target identity: project `aceedu-migration`
(`rough-hill-34131062`), database `aceedu`, branch `schema-migration`
(`br-lucky-cloud-bh5yv88b`), parent `main`, PostgreSQL 17.12. The live branch
is ready and non-default. `schools`, `enrollments`, and `sessions` remain
empty. The live `schema_migrations` ledger contains exactly the 30 expected
migration filenames.

No Supabase data transfer is requested: the user had one account and chose to
start fresh in Neon. `SOURCE_DATABASE_URL` is therefore intentionally unset;
the original Supabase account and database remain untouched. `DATABASE_URL`
and `MIGRATION_DATABASE_URL` connect to the existing Neon database; both
authenticate as `aceedu_owner`, which the user accepts for now. This is
functional but grants the application more database privilege than necessary.
The frontend is hosted on Cloudflare. A Vercel Express entry point and a
same-origin Cloudflare Worker proxy are now in the repository, but neither the
Vercel API nor the Worker has been deployed. The existing Neon Free project
also has a private `aceedu-files` bucket and a branch-scoped read/write
credential; the settings are stored only in ignored local `.env`. Neon Free
includes 5 GB of object storage per project, so stay within the included quota.

## Execution results

| Requirement | Result |
| --- | --- |
| Neon project/database/branch/PostgreSQL version | Verified: existing project/database/branch, PostgreSQL 17.12; branch is non-default and parent is `main` |
| Neon connection URLs | Both configured URLs connected to `aceedu`; application URL uses pooled hostname, migration URL direct hostname; both authenticate as `aceedu_owner` |
| Local Express API health | Existing server and the new Vercel Express entry both returned PostgreSQL health JSON in local smoke tests; the Vercel entry test used production configuration |
| Public Cloudflare URL (`https://aceedu-mvp.theacesmadeit.workers.dev/`) | Existing deployment serves the Vite shell; `/api/health` still returns HTML until the new Worker proxy is deployed and `API_ORIGIN` is configured |
| Existing foundation tables | Verified live; all three definitions matched the initial migration before application |
| Foundation row counts | Verified: schools 0, enrollments 0, sessions 0 after migrations |
| `schema_migrations` | Exactly 30 expected entries; no missing or extra ledger rows |
| Standalone migrations | 30 of 30 applied in order; each file's DDL and ledger insert were transactional, with several files grouped per connector transaction |
| Live schema inventory | 46 public tables, 73 public functions, 7 non-internal triggers, 263 constraints, 154 indexes |
| Security-definer functions | 0 in `public` |
| Live SQL smoke tests | Dashboard analytics, school short-name generation, and school-slug generation executed successfully |
| Neon integration suite via application pool | 2 live tests passed: query/RPC types, sessions, and concurrent pooled queries; tests used `aceedu_owner` |
| Supabase database export/data copy | Intentionally skipped; start with a new Neon school account. Supabase remains untouched |
| Neon Object Storage | Private bucket provisioned on the existing branch; branch-scoped storage read/write credential configured locally |
| Live private storage tests | Upload, download, expiration, unauthorized access, deletion, signed content length, and `If-None-Match` passed; browser CORS preflight allowed the AceEdu origin and rejected an unrelated origin |
| Tenant-isolation tests across isolated schools | Not run; no staging accounts or runtime application role |
| Cloudflare/API staging health check and application workflows | Vercel Express entry and Worker proxy code are ready, but neither has been deployed; public `/api/health` still returns HTML |
| EIS legacy records | EIS schema is present and EIS user/exam tables are empty; no records were exported or imported |

The full server/client suite is **121 passed, 0 failed, 0 skipped**, including
the three Cloudflare Worker tests, two live Neon database tests, and the live
Neon Object Storage lifecycle test. The Vite production build passed. Live
storage testing also confirmed browser CORS preflight behavior for the
configured origin. An earlier database test attempt hit a transient
DNS/connection timeout; the endpoint resolved and both database tests passed
on retry. Wrangler's dry-run could not complete because npm registry access
failed with `ECONNRESET`; no Worker deployment was attempted. A local
production-mode smoke test through the new Vercel Express entry returned
PostgreSQL health JSON; this does not verify a hosted Vercel function. Hosted
API and full browser application workflows remain unverified.

## Migration execution and validation

The already-existing target branch was inspected read-only, its three empty
foundation tables were compared to the generated initial migration, then each
migration was executed on that branch in sorted order with its ledger insert
in the same transaction; several files were grouped per connector
transaction. A temporary, owner-only SQL script executor was used because the
Neon SQL connector accepts one top-level command per statement; that helper
was removed after all migrations completed. One initial connector attempt
failed on a multi-command statement and rolled back; the retry was successful.
After local connection URLs were configured, `npm run neon:migrate` completed
idempotently and skipped all 30 already-recorded migrations.

PostgreSQL 17.12 accepted the complete migration set. The final live checks
confirmed 30/30 ledger entries, the schema inventory above, no public
security-definer functions, zero rows in the foundation tables, and successful
execution of selected application SQL functions. Three source migration
defects were fixed in the working tree before those files were applied:
missing PL/pgSQL `END;` terminators in the class-subject and class-promotion
migrations, and a misspelled pathway-subject table reference in a function.

Live adapter/session/concurrency integration tests passed through the pooled
URL, but used `aceedu_owner`. They do not verify least-privilege runtime
grants, tenant behavior with two authenticated schools, storage, or complete
workflows through the Express API.

The first live adapter run caught a bulk-insert column-selection defect. It was
fixed in `server/supabase.js`, and the complete live adapter test passed on
rerun.

## Deployment requirements and decisions

### Neon

- `DATABASE_URL` and `MIGRATION_DATABASE_URL` are configured locally and
  verified against the existing database. They currently use `aceedu_owner`;
  the user accepts this for initial hosting. Keep both values secret and use
  only the pooled `DATABASE_URL` for application runtime. The owner role's
  elevated privileges remain a security risk to address before handling
  sensitive production data.
- All 30 migrations are already applied on the existing `schema-migration`
  branch. Do not create another project/branch or rerun data imports.

### S3-compatible object storage

- Neon Object Storage is enabled on the existing free `schema-migration`
  branch. The private `aceedu-files` bucket, scoped read/write credential,
  path-style endpoint, and restricted CORS are configured and live-tested.
- The Neon Free plan includes 5 GB object storage per project. Monitor storage
  and egress so the project stays within free-plan limits.
- Lifecycle configuration is not enforced by Neon Object Storage; retain the
  existing server-side authorization and manage any required cleanup explicitly.

### Fresh account

- No source export or `SOURCE_DATABASE_URL` is needed for the chosen fresh
  start. Register the school account again after the Neon-backed API is
  reachable; the old Supabase account will not sign in against Neon.

### Staging deployment

- Import the repository into Vercel as an Express project, using the root
  `index.js` API entry point. Set `APP_ORIGIN` to the Cloudflare site URL,
  pooled `DATABASE_URL`, a fresh `SESSION_SECRET`, `TRUST_PROXY=true`, and all
  required Neon `OBJECT_STORAGE_*` settings from the ignored local `.env`.
- Do not put `MIGRATION_DATABASE_URL` or `SOURCE_DATABASE_URL` in the running
  API function.
- Set the Cloudflare Worker `API_ORIGIN` secret to the Vercel HTTPS origin,
  deploy `wrangler.json` only when ready to change live API routing, then
  verify `/api/health` through both origins returns PostgreSQL health JSON.

Opt-in tests also require `ACEEDU_RUN_DATABASE_INTEGRATION=true` and, for the
storage integration test,
`ACEEDU_RUN_STORAGE_INTEGRATION=true` plus
`ACEEDU_STORAGE_INTEGRATION_CONFIRM_NONPRODUCTION=true`. These flags do not
replace the required non-production credentials and branch checks.

## EIS legacy isolation

The EIS legacy migration has been applied to this staging schema. The EIS
legacy user and exam tables are empty, and no EIS records were exported or
copied. EIS tables lack the current school-level tenant model; do not expose
them through multi-school routes. Only `aceedu_owner` exists on this branch,
and that role can access legacy objects. Do not expose EIS through multi-school
routes; review EIS privileges before storing sensitive data. Keep any future
EIS data archive separate.

## Rollback and safety

The staging schema migrations committed on the existing `schema-migration`
branch. No source records or objects were transferred, and the original
Supabase database and Storage were not modified. Do not reset, drop, truncate,
or recreate the branch or tables to bypass issues. The Worker deployment has
not been run; deploying it will update the currently hosted Cloudflare Worker.

## Next safe actions

1. Create and deploy the Vercel Express project with the pooled `DATABASE_URL`,
   `APP_ORIGIN=https://aceedu-mvp.theacesmadeit.workers.dev`,
   `TRUST_PROXY=true`, a new `SESSION_SECRET`, and `OBJECT_STORAGE_*` values
   from ignored local `.env`. Keep migration credentials out of the runtime.
2. Set Cloudflare's Worker `API_ORIGIN` to the Vercel HTTPS origin, then
   deploy the repository's Worker configuration when ready to update the
   currently hosted Worker.
3. Verify `/api/health` through both Vercel and Cloudflare. Register a new
   school account in Neon; the previous Supabase account was intentionally
   not transferred.
4. Test login/session persistence, school isolation, core school workflows,
   private file access, and concurrent requests before accepting real school
   data.

No Supabase export, data copy, or production database change is needed for
this fresh start. The database and private object storage are ready; hosted
API, account registration, and end-to-end validation remain pending.
