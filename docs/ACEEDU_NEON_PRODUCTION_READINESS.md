# AceEdu Neon PostgreSQL Production Readiness

## Summary

The repository contains the credential-free migration implementation and
additional storage, adapter, tenant-isolation, and data-copy hardening. This
does not constitute production verification: no migrations, source export,
data copy, or live-traffic cutover have been run.

## 1. Durable object storage

Implemented:

- S3-compatible object storage using `@aws-sdk/client-s3` and
  `@aws-sdk/s3-request-presigner`.
- Private shared production bucket with keys namespaced by the existing
  `school-classroom-files` and `aceedu-registration-documents` buckets.
- Presigned PUT upload URLs and presigned GET/download URLs.
- Registration and classroom upload URLs point directly to the private object
  store rather than proxying file bytes through an application server.
- Signed PUT requests bind content length, content type, and
  `If-None-Match: *` to enforce size/type limits and prevent overwrites.
- Server-side 5 MB classroom limit and 15 MB registration limit.
- MIME/signature checks for registration documents.
- School and role authorization before signing, downloading, or deleting.
- Registration uploads are verified against the active school/form/document
  reservation, and classroom access is checked against school, class,
  teacher assignment, student roster, or parent-student link.
- Classroom attachments are uploaded before post creation, then their
  server-derived school/class/teacher path and stored size are verified before
  the post can reference them.
- Local signed-storage fallback for development only.
- Production startup rejects missing object-storage endpoint, credentials,
  and bucket configuration.

Required before production:

- Choose Cloudflare R2, AWS S3, or another S3-compatible private provider.
- Confirm that the provider supports conditional `If-None-Match` PUTs and
  signed `Content-Length` headers; the opt-in live test exercises these.
- Configure CORS for the AceEdu application origin, `GET`/`PUT`, and the
  `Content-Type` and `If-None-Match` headers.
- Configure lifecycle and backup policies.
- Provision separate lifecycle rules for classroom and registration content.
- Presigned URLs are bearer credentials until expiry; downloads are
  authorization-checked before signing, but a link cannot be revoked when
  access changes. Keep their expiry short and account for this residual risk.
- Confirm provider limits and browser CORS behavior in a non-production
  storage account.

## 2. Compatibility adapter audit

Supported actual patterns:

- `select`, `insert`, `update`, `upsert`, `delete`.
- `eq`, `neq`, `gt`, `gte`, `lt`, `lte`, `in`, `ilike`, `is`, `not`.
- `order`, `limit`, `range`.
- `single`, `maybeSingle`.
- `rpc` named arguments.
- Exact count for `select(columns, { count: "exact" })`.
- Nested selects for `class_level`, `rules`, `subjects`, and `subject`.
- Nested selects fetch the needed foreign key even when it was not requested,
  remove that helper column from returned rows, and reject unsupported
  relationships.
- `single()` requires exactly one row; `maybeSingle()` returns null for zero
  and errors for multiple rows.
- PostgreSQL bigint results remain strings to avoid JavaScript precision loss.
- Current RPC JSON/JSON-array argument names are serialized according to their
  migrated JSONB signatures; PostgreSQL integer/bigint arrays remain arrays.

Remaining production risk:

- The adapter is a compatibility boundary, not yet a full PostgreSQL query
  builder. Unsupported future PostgREST methods should fail explicitly rather
  than silently return incorrect data.
- Nested relationship hydration is limited to the four listed relationships;
  direct parameterized SQL should replace it for hot paths.
- JSON RPC serialization is an explicit allowlist tied to current function
  signatures and must be revisited when RPCs change.
- Neon must validate exact-count, JSONB, array, bigint, and function overload
  behavior before deployment.

## 3. PostgreSQL integration tests

Added opt-in Neon integration tests that exercise:

- Runs only with `ACEEDU_RUN_DATABASE_INTEGRATION=true`.
- Uses `DATABASE_URL`.
- Runs in a transaction and creates a temporary table.
- Filters, ordering, pagination, exact counts, insert/update/upsert/delete,
  missing/multiple cardinality, JSONB RPC arguments, bigint arrays/scalars,
  PostgreSQL sessions, and concurrent pooled queries.
- Fake-client unit tests verify nested relationship hydration and reject
  unsupported relationships.
- Skips safely in normal unit-test runs.

Still required:

- Apply the generated migration set to an isolated Neon branch.
- Run the opt-in tests against that isolated PostgreSQL 17 branch; they are
  currently skipped because no Neon URL/opt-in was supplied.
- Exercise nested relationship selects against the migrated schema.
- Add/run real migrated-function tests for each production RPC signature; the
  fixture RPC validates transport and PostgreSQL types, not application
  function semantics.
- Test object upload/download against a confirmed non-production provider.

## 4. Tenant isolation audit

Static review and tests verify:

- School routes derive IDs from `req.session.schoolId`.
- Portal routes derive school and member IDs from
  `req.portalMember.schoolId/memberId`.
- The school authorization middleware ignores body/query/param school IDs.
- Platform operator routes are restricted to operator middleware.
- Public school branding and slug routes do not expose private records.
- File authorization binds registration documents to the school/form
  reservation; classroom access is checked against active school membership,
  class assignment/roster, and parent-student relationships.
- File deletion is separately authorized, including teacher ownership of
  classroom posts.

Risks remaining:

- Live database tests are required to prove every nested membership check.
- Every operation that accepts student, parent, class, exam, fee, or document
  IDs must continue to verify both school and role context in SQL; the broad
  model/route audit is static and is not proof against a populated database.
- Platform operator operations are intentionally cross-school and need explicit
  operator authorization tests.
- Registration and file download/delete authorization need live tenant/role
  tests.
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

Static SQL review:

- The generated set includes 30 migrations, including the EIS legacy schema.
- Foreign keys, composite school-scoped foreign keys, indexes, checks,
  functions, and triggers were reviewed for their standalone definitions.
- All generated security-definer routines are converted to security-invoker.
- Original Supabase role grants and RLS enablement are omitted.
- Application authorization must supply tenant and role context.
- The EIS legacy tables preserve the old schema (including tables without
  `school_id`) and are not referenced by the active `server/` routes/models.
  They are unsafe to expose through a new multi-school route without a separate
  tenant design.
- Supabase-only SQL is absent from `neon/migrations/`.

Remaining SQL work:

- Apply and execute the migrations on an isolated Neon PostgreSQL 17 branch;
  no local `psql`/Docker runtime was available for SQL execution.
- Live-test `CREATE`, triggers, identity/generated columns, functions, and the
  EIS legacy tables and exam attempts.
- Validate every function that performs deletes or updates to relationship rows.
- Add explicit migration rollback or recovery documentation.
- Review application-role grants because security-invoker routines no longer
  inherit definer privileges.

## 6. Data migration script audit

Implemented safeguards:

- Requires direct target and explicit confirmation.
- Uses repeatable-read, read-only source snapshot semantics.
- Uses one target transaction and one source snapshot.
- Refuses non-empty target application tables.
- Uses foreign-key dependency ordering.
- Uses keyset pagination for primary-key tables and fails closed on
  self-referential or cyclic foreign-key dependencies.
- Resets identity and serial sequences after copy.
- Compares exact bigint source/target counts per table.
- Checks foreign-key constraints after copy.
- Rolls back target and source snapshot on failure.

Remaining risks:

- Cyclic/self-referential foreign-key groups stop migration instead of
  attempting an unsafe copy.
- Tables without primary keys fall back to offset pagination and must be
  reviewed for stability.
- Foreign-key metadata validation must be live-tested against PostgreSQL 17.
- The one-transaction copy can hold substantial target locks/WAL for large
  datasets; schedule and size a staged run before production.
- Tables without primary keys and storage binaries still need a reviewed
  copy/verification plan. Supabase Storage objects are not copied by SQL.
- Large object/binary fields may require a separate storage transfer.
- Sessions are included, but old session secrets may invalidate sessions.
- Confirm the source-table allowlist and target data state before setting the
  explicit migration confirmation flag.

## 7. Neon connection separation

Verified:

- Normal traffic uses `DATABASE_URL` through `pg.Pool`.
- `MIGRATION_DATABASE_URL` is used only by the direct migration runner.
- Direct and pooled environment variables are separate.
- Pool timeout and idle timeout settings are configurable.
- Graceful pool shutdown is implemented.
- The guarded migration scripts use only `MIGRATION_DATABASE_URL`; application
  traffic uses the `DATABASE_URL` pool.

Still required:

- Confirm Neon `DATABASE_URL` uses the pooler endpoint.
- Confirm `MIGRATION_DATABASE_URL` uses the direct endpoint.
- Confirm production environment variables on the chosen host (Render is
  documented in `README.md`).
- Confirm SSL/TLS configuration.
- Add external Neon health monitoring.

## 8. Remaining production risks

High:

- Live database credentials and isolated Neon schema have not been validated.
- Supabase Storage objects have not been migrated or copied.
- Live tenant isolation has not been exercised.
- Direct signed upload, provider conditional-write semantics, CORS, and object
  authorization have not been exercised against a live S3-compatible account.
- PostgreSQL 17 has not parsed or executed the generated migration set.

Medium:

- Compatibility adapter should be replaced by direct parameterized SQL over time.
- Local storage fallback must not be used in production.
- Expired-but-not-yet-expired signed download URLs remain usable by whoever
  possesses them.
- Keyless tables and large data sets need staged migration planning.

Low:

- Existing bundle chunk warning is not migration-blocking.
- Unit-test count and build output are currently healthy.

## 9. Tests passed

- Server suite: 118 tests, 115 passed, 0 failed, 3 opt-in integration tests
  skipped.
- Skips: 2 Neon integration tests (no `DATABASE_URL`/opt-in) and 1 S3
  integration test (no non-production storage credentials/opt-in).
- Vite production build passed.
- Node syntax checks passed for adapter, storage, integration tests, and data
  migration script.
- No live Neon or object-storage test has passed yet.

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
