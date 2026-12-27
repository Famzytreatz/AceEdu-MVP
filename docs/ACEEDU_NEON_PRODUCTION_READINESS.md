# AceEdu Neon PostgreSQL Production Readiness

## Summary

The repository has completed the credential-free migration implementation
phase. Live schema application, source export, data copy, and production
cutover remain intentionally blocked until Neon and source credentials are
provided through secure environment configuration.

## 1. Durable object storage

Implemented:

- S3-compatible object storage using `@aws-sdk/client-s3` and
  `@aws-sdk/s3-request-presigner`.
- Private shared production bucket with keys namespaced by the existing
  `school-classroom-files` and `aceedu-registration-documents` buckets.
- Presigned PUT upload URLs and presigned GET/download URLs.
- Server-side 5 MB classroom limit and 15 MB registration limit.
- MIME/signature checks for registration documents.
- Tenant IDs in server-generated storage paths.
- Local signed-storage fallback for development only.
- Production startup rejects missing object-storage endpoint, credentials,
  and bucket configuration.

Required before production:

- Choose Cloudflare R2, AWS S3, or another S3-compatible private provider.
- Configure CORS for the AceEdu application origin.
- Configure lifecycle and backup policies.
- Provision separate lifecycle rules for classroom and registration content.
- Add object-level authorization middleware for direct file routes.
- Confirm multipart or large-file behavior if limits are increased later.

## 2. Compatibility adapter audit

Supported actual patterns:

- `select`, `insert`, `update`, `upsert`, `delete`.
- `eq`, `neq`, `gt`, `gte`, `lt`, `lte`, `in`, `ilike`, `is`, `not`.
- `order`, `limit`, `range`.
- `single`, `maybeSingle`.
- `rpc` named arguments.
- Exact count for `select(columns, { count: "exact" })`.
- Nested selects for `class_level`, `rules`, `subjects`, and `subject`.

Remaining production risk:

- The adapter is a compatibility boundary, not yet a full PostgreSQL query
  builder. Unsupported future PostgREST methods should fail explicitly rather
  than silently return incorrect data.
- Nested relationship hydration is currently modeled by known foreign-key
  patterns. Direct parameterized SQL should replace it for all hot paths.
- PostgreSQL insert/update JSON values, arrays, and bigint[] RPC parameters
  require live tests for every RPC signature.
- Single-row methods should explicitly detect multiple or missing rows where
  application semantics require it.
- Range pagination and exact-count behavior require Neon integration tests.

## 3. PostgreSQL integration tests

Added an opt-in integration test harness:

- Runs only with `ACEEDU_RUN_DATABASE_INTEGRATION=true`.
- Uses `DATABASE_URL`.
- Runs in a transaction and creates a temporary table.
- Skips safely in normal unit-test runs.

Still required:

- Apply the generated migration set to an isolated Neon branch.
- Execute query-builder integration tests for select/filter/order/pagination.
- Execute all RPC functions with live JSON, arrays, and bigint parameters.
- Test nested relationship selects.
- Test concurrent writes and session persistence.
- Test object upload/download with a non-production object-storage account.

## 4. Tenant isolation audit

Verified:

- School routes derive IDs from `req.session.schoolId`.
- Portal routes derive school and member IDs from
  `req.portalMember.schoolId/memberId`.
- The school authorization middleware ignores body/query/param school IDs.
- Platform operator routes are restricted to operator middleware.
- Public school branding and slug routes do not expose private records.

Risks remaining:

- Live database tests are required to prove every nested membership check.
- Every operation that accepts student, parent, class, exam, fee, or document
  IDs must verify both school and role context in live SQL.
- Platform operator operations are intentionally cross-school and need explicit
  operator authorization tests.
- Registration and file downloads need live tenant/role tests.
- RLS has been intentionally removed from standalone migrations; all isolation
  must be enforced by middleware and parameterized SQL.

## 5. SQL migration audit

All 30 source migrations were converted and reviewed for:

- Standalone table creation.
- Primary and foreign keys.
- Identity columns.
- Indexes and unique constraints.
- Check constraints.
- Triggers and trigger functions.
- Supabase Storage references.
- Supabase role and RLS references.

Security definer conversion:

- All generated `security definer` markers are converted to
  `security invoker`.
- Original Supabase role grants and RLS enablement are omitted.
- Application authorization must supply tenant and role context.

Supabase-only SQL is absent from `neon/migrations/`.

Remaining SQL work:

- Apply the migrations to an isolated Neon PostgreSQL 17 branch.
- Execute `CREATE`, trigger, identity, generated-column, and function syntax
  validation under Neon.
- Live-test the EIS legacy tables and legacy exam attempts.
- Validate every function that performs deletes or updates to relationship rows.
- Add explicit migration rollback or recovery documentation.

## 6. Data migration script audit

Implemented safeguards:

- Requires direct target and explicit confirmation.
- Uses repeatable-read, read-only source snapshot semantics.
- Uses one target transaction and one source snapshot.
- Refuses non-empty target application tables.
- Uses foreign-key dependency ordering.
- Uses keyset pagination for tables with primary keys.
- Resets identity sequences after copy.
- Checks source/target counts for every table.
- Checks foreign-key constraints after copy.
- Rolls back target and source snapshot on failure.

Remaining risks:

- Cyclic foreign-key groups stop migration instead of unsafe-copying.
- Tables without primary keys fall back to offset pagination and must be
  reviewed for stability.
- Foreign-key metadata validation must be live-tested against PostgreSQL 17.
- Data migration should record source and target checksums or IDs for
  repeatability.
- Large object/binary fields may require a separate storage transfer.
- Supabase Storage object files are not migrated by the SQL data script.
- Sessions are included, but old session secrets may invalidate sessions.

## 7. Neon connection separation

Verified:

- Normal traffic uses `DATABASE_URL` through `pg.Pool`.
- `MIGRATION_DATABASE_URL` is used only by the direct migration runner.
- Direct and pooled environment variables are separate.
- Pool timeout and idle timeout settings are configurable.
- Graceful pool shutdown is implemented.

Still required:

- Confirm Neon `DATABASE_URL` uses the pooler endpoint.
- Confirm `MIGRATION_DATABASE_URL` uses the direct endpoint.
- Confirm Vercel production environment variables.
- Confirm SSL/TLS configuration.
- Add external Neon health monitoring.

## 8. Remaining production risks

High:

- Live database credentials and isolated Neon schema have not been validated.
- Supabase Storage objects have not been migrated or copied.
- Live tenant isolation has not been exercised.

Medium:

- Compatibility adapter should be replaced by direct parameterized SQL over time.
- Local storage fallback must not be used in production.
- Cyclic dependencies require an explicit data-copy plan.

Low:

- Existing bundle chunk warning is not migration-blocking.
- Unit-test count and build output are currently healthy.

## 9. Tests passed

- Unit suite: 111 passed.
- 1 live Neon integration test intentionally skipped without opt-in.
- Vite production build passed.
- Node syntax checks passed for adapter, storage, and data scripts.

## 10. Deployment blockers

Do not deploy live traffic until:

1. Neon credentials are available securely.
2. Migrations are applied to an isolated migration branch.
3. PostgreSQL 17 integration tests pass.
4. Data migration is run in a staged target and counts/FKs validate.
5. Private object storage is configured and CORS-tested.
6. Tenant-isolation tests pass against real data.
7. Session persistence and concurrent request tests pass.
8. Production cutover is explicitly authorized.
