# AceEdu Neon Migration Final Report

## Status

**NEON STAGING READY — FRESH-ACCOUNT HOSTING SETUP PENDING**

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
The site is hosted on Cloudflare. A same-origin Worker proxy and deployment
configuration are now in the repository, but neither the Render API nor a
Worker deployment has been configured. Do not expose or send credentials
through chat.

## Execution results

| Requirement | Result |
| --- | --- |
| Neon project/database/branch/PostgreSQL version | Verified: existing project/database/branch, PostgreSQL 17.12; branch is non-default and parent is `main` |
| Neon connection URLs | Both configured URLs connected to `aceedu`; application URL uses pooled hostname, migration URL direct hostname; both authenticate as `aceedu_owner` |
| Local Express API health | Server started against Neon; `/api/health` returned `status=ok`, `database=postgresql` in development configuration |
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
| S3-compatible object transfer and browser upload/download/CORS | Not run; no non-production target bucket or object-storage credentials |
| Tenant-isolation tests across isolated schools | Not run; no staging accounts or runtime application role |
| Cloudflare/API staging health check and application workflows | Worker proxy code is ready and unit-tested, but Render API and Cloudflare deployment are not configured; public `/api/health` still returns HTML |
| EIS legacy records | EIS schema is present and EIS user/exam tables are empty; no records were exported or imported |

The current full server/client suite is **120 passed, 0 failed, 1 skipped**,
including the three Cloudflare Worker proxy tests and the two live Neon
integration tests. The Vite production build passed. The skipped optional test
is the object-storage integration test. An initial live Neon test attempt hit
a transient DNS/connection timeout; endpoint DNS and TCP checks succeeded and
both database tests passed on retry. Wrangler's dry-run could not complete
because npm registry access failed with `ECONNRESET`; no Worker deployment
was attempted. These results do not establish hosted API or storage readiness.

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

- A private Cloudflare R2 bucket for new uploads, its account endpoint, bucket
  name, and access key/secret with bucket-scoped object permissions.
- Configure CORS for the exact frontend origin, `GET`/`PUT`,
  `Content-Type`, and `If-None-Match`; test signed upload/download before
  accepting private files.

### Fresh account

- No source export or `SOURCE_DATABASE_URL` is needed for the chosen fresh
  start. Register the school account again after the Neon-backed API is
  reachable; the old Supabase account will not sign in against Neon.

### Staging deployment

- Create a Render Node Web Service with `npm ci && npm run build` and `npm
  start`; set `NODE_ENV=production`, `APP_ORIGIN` to the Cloudflare site URL,
  `DATABASE_URL`, a fresh `SESSION_SECRET`, `TRUST_PROXY=true`, and all
  required R2 settings. Render supplies `PORT`.
- Do not put `MIGRATION_DATABASE_URL` in the running API service.
- Set the Cloudflare Worker `API_ORIGIN` variable to the Render HTTPS origin,
  deploy `wrangler.json`, then verify both the Render and Cloudflare
  `/api/health` responses return PostgreSQL health JSON.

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

1. Create the private R2 bucket, scoped access token, and CORS settings; add
   the `OBJECT_STORAGE_*` settings to Render.
2. Create and deploy the Render Node Web Service with the pooled
   `DATABASE_URL`, `APP_ORIGIN=https://aceedu-mvp.theacesmadeit.workers.dev`,
   `TRUST_PROXY=true`, and a new `SESSION_SECRET`. Keep migration credentials
   out of the running API service.
3. Set Cloudflare's Worker `API_ORIGIN` to the Render HTTPS origin, then
   deploy the repository's Worker configuration when ready to update the
   currently hosted Worker.
4. Verify `/api/health` through both Render and Cloudflare. Register a new
   school account in Neon; the previous Supabase account was intentionally
   not transferred.
5. Test login/session persistence, school isolation, core school workflows,
   private file access, and concurrent requests before accepting real school
   data.

No Supabase export, data copy, or production database change is needed for
this fresh start. The staging schema and Neon connection are ready; hosted API,
R2 storage, account registration, and end-to-end validation remain pending.
