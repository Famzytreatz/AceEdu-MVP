# AceEdu Neon Migration Final Report

## Status

**STAGING SCHEMA APPLIED — APPLICATION AND DATA CUTOVER BLOCKED**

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

`SOURCE_DATABASE_URL` and the required target object-storage settings are not
configured locally. `DATABASE_URL` and `MIGRATION_DATABASE_URL` are configured
and both connected successfully to the existing database on 2027-01-01; the
application URL uses the pooled hostname, but both URLs authenticate as
`aceedu_owner`. Neon metadata previously reported `pooler_enabled: false`,
although the pooled URL connected. The user reports that the site is hosted
on Cloudflare and selected the separate Node-compatible API-host approach, but
no API host or Cloudflare route is configured in this repository. A local
Express startup and `/api/health` check passed in development configuration.
Do not expose or send credentials through chat.

## Execution results

| Requirement | Result |
| --- | --- |
| Neon project/database/branch/PostgreSQL version | Verified: existing project/database/branch, PostgreSQL 17.12; branch is non-default and parent is `main` |
| Neon connection URLs | Both configured URLs connected to `aceedu`; application URL uses pooled hostname, migration URL direct hostname; both authenticate as `aceedu_owner` |
| Local Express API health | Server started against Neon; `/api/health` returned `status=ok`, `database=postgresql` in development configuration |
| Public Cloudflare URL (`https://aceedu-mvp.theacesmadeit.workers.dev/`) | Frontend serves the Vite shell; `/api/health` returns the same HTML instead of API JSON, so the Express API is not routed at that hostname |
| Existing foundation tables | Verified live; all three definitions matched the initial migration before application |
| Foundation row counts | Verified: schools 0, enrollments 0, sessions 0 after migrations |
| `schema_migrations` | Exactly 30 expected entries; no missing or extra ledger rows |
| Standalone migrations | 30 of 30 applied in order; each file's DDL and ledger insert were transactional, with several files grouped per connector transaction |
| Live schema inventory | 46 public tables, 73 public functions, 7 non-internal triggers, 263 constraints, 154 indexes |
| Security-definer functions | 0 in `public` |
| Live SQL smoke tests | Dashboard analytics, school short-name generation, and school-slug generation executed successfully |
| Neon integration suite via application pool | 2 live tests passed: query/RPC types, sessions, and concurrent pooled queries; tests used `aceedu_owner` |
| Supabase database export/data copy | Not run; `SOURCE_DATABASE_URL` is not configured and Supabase remains untouched |
| S3-compatible object transfer and browser upload/download/CORS | Not run; no non-production target bucket or object-storage credentials |
| Tenant-isolation tests across isolated schools | Not run; no staging accounts or runtime application role |
| Cloudflare/API staging health check and application workflows | Public `/api/health` does not reach Express; the selected separate API host and Cloudflare route are not configured |
| EIS legacy records | EIS schema is present and EIS user/exam tables are empty; no records were exported or imported |

The current full server/client suite is **117 passed, 0 failed, 1 skipped**.
The Vite production build passed. The local Express health check passed in
development configuration. The skipped optional test is the
object-storage integration test; the two opt-in Neon tests were run separately
and passed. On a later rerun, an initial attempt hit a transient DNS/connection
timeout; endpoint DNS and TCP checks succeeded and both live Neon tests passed
on retry. These results do not establish full application or production
readiness.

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

## Exact missing credentials and resources

### Neon

- `DATABASE_URL` and `MIGRATION_DATABASE_URL` are configured locally and
  verified against the correct database. Both currently use `aceedu_owner`;
  replace the runtime URL with a restricted role before deployment.
- Neon confirms the identity and permissions of the user-reported existing
  project, database, PostgreSQL version, and `schema-migration` branch. Do not
  create another project or branch.
- Separate migration-role credentials with DDL privileges.
- Separate limited application-role credentials, with only required table
  DML and function execution permissions.
- Dedicated integration-test role and pooled URL. The current database
  integration fixture creates a temporary table and a public test function,
  so this branch-only role needs `TEMP` and `CREATE`; do not grant those
  privileges permanently to the runtime role.
- Neon console/API or secure connection access sufficient to verify branch
  ancestry, database identity, version, and existing data. Do not create a
  second project or branch.

### S3-compatible object storage

- A private, non-production bucket and its endpoint, region, and bucket name.
- Dedicated staging access key ID and secret, scoped to the two AceEdu
  namespaces and required read/write/delete operations.
- Separate source Storage read/list credentials for export and integrity
  inventory.
- Provider configuration for the exact HTTPS staging origin, `GET` and `PUT`,
  and `Content-Type` and `If-None-Match` CORS headers.
- Confirmation that the provider supports presigned `Content-Length`,
  `Content-Type`, and conditional `If-None-Match: *` PUTs.

### Supabase source exports

- `SOURCE_DATABASE_URL` for a verified read-only database role with required
  schema/table/sequence read access; it is not currently configured.
- Supabase API credentials are present in the local `.env`, but no export has
  been performed with them.
- Read/list credentials for the private Supabase Storage buckets.
- An encrypted, access-controlled destination for database dumps, object
  exports, manifests, and checksums, outside GitHub.

### Staging deployment

- Provision an HTTPS staging origin on the selected separate Node-compatible
  API host. The backend is a long-running Express/Node server.
- Configure Cloudflare to proxy same-origin `/api` requests to that API host;
  the supplied public URL currently returns the SPA shell rather than API JSON.
  Preserve session-cookie behavior and verify `/api/health` returns JSON.
- Staging runtime values for `DATABASE_URL`, `SESSION_SECRET`, `APP_ORIGIN`,
  `OBJECT_STORAGE_ENDPOINT`, `OBJECT_STORAGE_REGION`,
  `OBJECT_STORAGE_BUCKET`, `OBJECT_STORAGE_ACCESS_KEY_ID`,
  `OBJECT_STORAGE_SECRET_ACCESS_KEY`, and `TRUST_PROXY` as applicable.
- Keep `MIGRATION_DATABASE_URL` and `SOURCE_DATABASE_URL` out of normal
  application runtime configuration.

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
so a separate restricted application role and explicit EIS privilege review
remain mandatory before application connectivity is configured. Keep any
future EIS data archive separate.

## Rollback and safety

The staging schema migrations committed on the existing `schema-migration`
branch. No source records or objects were transferred, and the original
Supabase database and Storage were not modified. Do not reset, drop, truncate,
or recreate the branch or tables to bypass issues. Production traffic has not
been switched; production cutover and source decommissioning remain
unauthorized.

## Next safe actions

1. Configure `DATABASE_URL` with the existing branch's pooled hostname and
   configure `MIGRATION_DATABASE_URL` with its direct hostname; use a
   least-privilege runtime role and a separate migration role. Do not use
   `aceedu_owner` for normal application traffic.
2. Confirm pooling is enabled/usable for the configured runtime connection;
   Neon currently reports `pooler_enabled: false` despite listing a pooled
   hostname.
3. Run the opt-in PostgreSQL integration suite, migrated-RPC tests, and
   application health check using secure configuration.
4. Provision the private non-production S3-compatible bucket and run signed
   upload/download, CORS, expiry, authorization, and delete tests.
5. Create isolated staging school identities and test tenant/role denials,
   sessions, registration, examinations, finance, and concurrent requests.
6. Prepare read-only encrypted Supabase exports. Keep EIS records separate;
   verify source/target row counts, foreign keys, identities/sequences, and
   object hashes before any explicitly authorized data transfer.
7. Provision and validate the separate Node API host, then route `/api` to it
   from the Cloudflare frontend. Do not switch production traffic.

**Production cutover readiness: NOT READY.** The staging schema is applied
and verified, but application credentials, integration testing, storage,
source export/data transfer, and deployment validation remain outstanding.
