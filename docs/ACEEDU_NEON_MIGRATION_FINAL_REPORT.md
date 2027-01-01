# AceEdu Neon Migration Final Report

## Status

**STAGING MIGRATION BLOCKED — CREDENTIALS OR INFRASTRUCTURE MISSING**

This checkout is on local Git branch `main` at commit
`8e9a493c0130cb00d3f2414709c379f27262eb8a`. The report file is untracked; no
other local changes were present at the latest check. No external database,
object store, or Vercel deployment was accessed. No SQL or data migration was
run.

The user reports that Neon project `aceedu-migration` (project ID
`rough-hill-34131062`), database `aceedu`, PostgreSQL 17, branch
`schema-migration` (branch ID `br-lucky-cloud-bh5yv88b`, parent `main`) exists
and that `schools`, `enrollments`, and `sessions` each contain zero records.
These details are recorded as user-provided infrastructure evidence, not
independently verified from Neon.

Local preflight checked process and `.env` configuration without printing
values. `DATABASE_URL`, `MIGRATION_DATABASE_URL`, `SOURCE_DATABASE_URL`, and
all checked object-storage variables are absent. Local `APP_ORIGIN` and
`SESSION_SECRET` exist but do not constitute staging runtime configuration.
Because the Neon URLs are missing, the existing branch, actual database,
PostgreSQL version, schemas, migration ledger, and table contents could not be
independently inspected. No second Neon project or branch was created.

## Execution results

| Requirement | Result |
| --- | --- |
| Neon project/database/PostgreSQL version/branch identity | User reports the expected existing project/database/PostgreSQL 17/branch. Not independently verified; no Neon credentials available. |
| Existing foundation tables and row counts | User reports `schools`, `enrollments`, and `sessions` exist with zero rows. Not independently verified. |
| Existing schema_migrations contents | Not inspected; no Neon credentials available |
| Child validation branch | Not created; following the instruction not to create another branch |
| Standalone migrations applied | 0; no migration was attempted |
| Tables, constraints, indexes, functions and triggers verified live | Not verified |
| Supabase database export | Not created; no read-only source connection |
| Supabase Storage export | Not created; no source Storage read/list credentials |
| Source/target record counts | N/A; no export or copy |
| Data-copy and foreign-key verification | N/A; no data copy |
| Identity/serial sequence verification | N/A; no target schema |
| S3 object counts and SHA-256 checksums | N/A; no bucket or source Storage access |
| Tenant isolation on two staging schools | Not run; no staging database or test identities |
| Authentication/session, examination, finance, parent and concurrency tests | Not run live |
| Real-browser upload/download/CORS testing | Not run; no bucket or staging origin |
| Vercel staging URL and health check | Not available; no Vercel staging access/configuration |
| EIS legacy data | Not exported or imported; it remains isolated from any data transfer |

The previously recorded automated suite result is **118 passed, 0 failed, 3
skipped**. The skipped tests are the two opt-in Neon integration tests and the
opt-in S3-compatible storage test. These results are not live infrastructure
verification and must not be reported as staging completion.

## Latest local migration review

Static inspection of the checked-out migration set found 30 generated SQL
files. `20261021000000_initial_schema.sql` declares `schools`, `enrollments`,
and `sessions` using `CREATE TABLE IF NOT EXISTS`, and declares its five
foundation indexes using `CREATE INDEX IF NOT EXISTS`. The next
`20261021130000_enrollment_profiles.sql` adds enrollment columns with
`ADD COLUMN IF NOT EXISTS`.

No `DROP TABLE`, `TRUNCATE`, or `DROP SCHEMA` statement was found in the
generated migration files. This is a local text review, not execution or
PostgreSQL 17 validation. The initial `IF NOT EXISTS` clauses prevent those
three existing tables from being recreated, but PostgreSQL does not compare
the existing column types, nullability, defaults, identity definitions,
constraints, or indexes to the declarations when it skips a table. Later
migrations also contain unguarded `CREATE TABLE` and `ADD CONSTRAINT`
statements for objects that should be new. Therefore do not run the complete
migration runner until the remote schema, `schema_migrations` ledger, and
expected object definitions have been compared.

When secure credentials become available, perform read-only Neon preflight
first: establish the actual database and branch from each connection without
logging the URL; query `current_database()`, `version()`, and the configured
branch identity; list `public` tables; inspect `schema_migrations` if it
exists; and compare column metadata, constraints, indexes, identities, and
sequences for the three existing foundation tables to the initial migration.
Also inspect table row counts and unexpected objects. Stop on any mismatch or
unrecorded pre-existing migration state. Only if those checks match should
`npm run neon:migrate` be run with the direct `MIGRATION_DATABASE_URL`. Its
tracking table is created if absent and each SQL file and ledger insert are
committed in one per-file transaction; earlier successful files remain
committed if a later file fails. Stop at the first error, retain logs without
secrets, and do not drop/recreate tables or reset the branch to bypass a
failure.

## Exact missing credentials and resources

### Neon

- `DATABASE_URL`: pooled endpoint for the isolated validation branch and
  staging application.
- `MIGRATION_DATABASE_URL`: direct endpoint for the isolated validation
  branch.
- Neon confirms the identity and permissions of the user-reported existing
  project, database, PostgreSQL version, and `schema-migration` branch. Do not
  create another project or branch.
- Migration-role credentials with DDL privileges.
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
  schema/table/sequence read access.
- Read/list credentials for the private Supabase Storage buckets.
- An encrypted, access-controlled destination for database dumps, object
  exports, manifests, and checksums, outside GitHub.

### Staging deployment

- A separate non-production Vercel project/deployment and HTTPS staging
  origin.
- Staging runtime values for `DATABASE_URL`, `SESSION_SECRET`, `APP_ORIGIN`,
  `OBJECT_STORAGE_ENDPOINT`, `OBJECT_STORAGE_REGION`,
  `OBJECT_STORAGE_BUCKET`, `OBJECT_STORAGE_ACCESS_KEY_ID`,
  `OBJECT_STORAGE_SECRET_ACCESS_KEY`, and `TRUST_PROXY` as applicable.
- Vercel project access and a staging domain/TLS configuration.
- Keep `MIGRATION_DATABASE_URL` and `SOURCE_DATABASE_URL` out of normal
  application runtime configuration.

Opt-in tests also require `ACEEDU_RUN_DATABASE_INTEGRATION=true` and, for the
storage integration test,
`ACEEDU_RUN_STORAGE_INTEGRATION=true` plus
`ACEEDU_STORAGE_INTEGRATION_CONFIRM_NONPRODUCTION=true`. These flags do not
replace the required non-production credentials and branch checks.

## EIS legacy isolation

The EIS legacy migration is present in the standalone migration set. EIS
tables lack the current school-level tenant model. No EIS data was exported or
copied. If schema migrations are later applied, verify that the runtime
application role has no access to `public.eis_*`, and do not expose those
tables through multi-school routes. Keep any future EIS data archive separate.

## Rollback and safety

No external operation occurred, so there is nothing to roll back. The original
Supabase database and Storage were not modified. Before a future attempt,
verify the user-reported existing `schema-migration` branch against secure
connection identity and inspect its current objects. Do not create another
branch unless separately authorized. The migration runner commits each
migration separately, so on failure stop, preserve the branch and logs, and do
not drop, truncate, or reset objects to bypass safeguards.

Production traffic has not been switched. No production cutover, source
decommissioning, or destructive operation is authorized by this report.

## Next safe actions

Once credentials and resources are supplied through secure environment
configuration, resume in this order:

1. Confirm that pooled and direct Neon URLs both identify the user-reported
   existing `schema-migration` branch and `aceedu` database; independently
   verify PostgreSQL 17.
2. Read-only inspect table contents, `schema_migrations`, and the exact
   foundation definitions; compare them to the generated initial migration.
   Stop on mismatches or unexpected target data.
3. Provision and validate the private non-production bucket and CORS/signing.
4. Apply remaining migrations using only the verified direct URL, relying on
   the existing idempotent foundation DDL and migration tracking. Stop at the
   first error; never drop/recreate foundation tables.
5. Run live Neon and actual migrated-RPC tests using the dedicated
   integration role.
6. Create synthetic School A and B fixtures and run tenant/role denial tests.
7. Prepare read-only encrypted Supabase exports; keep EIS data separate.
8. Compare inventories and target contents before any explicitly authorized
   staging data copy. If seeded target rows or schema mismatches exist, stop;
   do not truncate or delete them.
9. Transfer files separately and verify counts, sizes, metadata, and SHA-256
   checksums.
10. Run application and real-browser tests, then deploy only to the separate
   Vercel staging environment.

**Production cutover readiness: NOT READY.** No staging environment has yet
been verified.
