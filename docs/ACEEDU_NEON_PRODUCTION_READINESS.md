# AceEdu Neon PostgreSQL Production Readiness

## Summary

The full schema migration set has been applied to the existing Neon
`schema-migration` staging branch and verified on PostgreSQL 17.12. The pooled
application URL and direct migration URL connect; both currently authenticate
as `aceedu_owner`, which the user accepts for initial hosting. The live
database tests and Vite build pass, and a local Express health check returned
`status=ok`. The user chose a fresh Neon account instead of copying the single
old Supabase account; no source export or data transfer is planned. A
Cloudflare Worker proxy and deployment config have been added and unit-tested,
and a private Neon Object Storage bucket is provisioned on the existing branch.
Its scoped credential and CORS are configured locally and live-tested. The
Vercel Express entry point is prepared, but the API and Worker have not
been deployed yet. The current public `/api/health` still returns SPA HTML
until that deployment.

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

Verified on the existing Neon Free project:

- Private `aceedu-files` bucket on `schema-migration`, with a branch-scoped
  storage read/write credential and path-style S3 endpoint.
- Signed upload/download, content length, `If-None-Match`, expiration,
  unauthorized access, and deletion passed against the live endpoint.
- CORS preflight allowed the AceEdu Cloudflare origin and rejected an
  unrelated origin.
- Neon Free includes up to 5 GB object storage per project. Monitor storage
  and egress to stay within included limits.
- Neon stores lifecycle configuration but does not enforce lifecycle rules;
  clean up objects explicitly if retention limits are required.

Still required before production use:

- Exercise uploads/downloads through the deployed app in a real browser.
- Presigned URLs are bearer credentials until expiry; downloads are
  authorization-checked before signing, but a link cannot be revoked when
  access changes. Keep their expiry short and account for this residual risk.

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

Live schema evidence (Neon connector, existing `schema-migration` branch):

- 30/30 migration ledger entries match the checked-in migration filenames.
- 46 public tables, 73 public functions, 7 non-internal triggers, 263
  constraints, and 154 indexes.
- Zero public security-definer functions.
- `schools`, `enrollments`, and `sessions` remain empty.
- Dashboard analytics, short-name generation, and school-slug generation
  returned expected results on live PostgreSQL 17.12.

Live validation on 2027-01-01:

- Both opt-in PostgreSQL integration tests passed against the configured
  `DATABASE_URL`, including query/RPC types, session persistence, and
  concurrent pooled queries. The tests use transactions and leave no fixture
  data behind.
- The full server/client test command now passes 121 tests with 0 failures and
  0 skipped tests, including the live object-storage integration test. The
  Vite production build passed.
- The live tests used `aceedu_owner`; they do not validate least-privilege
  runtime grants or complete application workflows.
- The live adapter test initially found a bulk-insert column-selection bug.
  The bug was fixed, and both live PostgreSQL integration tests passed on
  rerun.

Still required:

- Exercise nested relationship selects against the migrated schema.
- Add/run real migrated-function tests for each production RPC signature; the
  fixture RPC validates transport and PostgreSQL types, not application
  function semantics.
- Test object uploads/downloads through the deployed API and browser.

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

Migration execution evidence:

- All 30 migrations applied in order, with each file's DDL and ledger insert
  in the same transaction; several files shared a connector transaction
  batch. Foundation table definitions were compared to the target before
  applying follow-on migrations.
- PostgreSQL 17.12 accepted the migration DDL. The migration runner could not
  be used locally because its direct URL is not configured; a temporary
  owner-only script helper was removed after connector execution.
- Three defects were corrected in the working tree before applying their
  migrations: missing PL/pgSQL `END;` terminators in class-subject and
  class-promotion migrations, and a misspelled pathway-subject table
  reference.

Remaining SQL work:

- Exercise the migrated RPCs and triggers with representative fixture data
  and expected authorization denials.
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

Live infrastructure evidence and remaining work:

- The existing branch has an active read-write endpoint and a pooled hostname.
- Both URLs were tested successfully against the existing database; the
  application URL used the pooled hostname. Neon metadata previously reported
  `pooler_enabled: false`, so confirm provider-side pooling configuration
  before production use.
- Both current URLs authenticate as `aceedu_owner`. The user accepts the
  owner role for initial hosting; this is a security risk because runtime
  credentials have broader privileges than necessary. Keep the credentials
  private and create a restricted role before handling sensitive production
  data.
- `DATABASE_URL` and `MIGRATION_DATABASE_URL` are configured locally and were
  verified against the existing database; keep the direct URL out of app
  runtime.
- Verify TLS and configure external Neon health monitoring.

## 8. Remaining production risks

High:

- The Express API has not been deployed to Vercel, and the Cloudflare Worker
  proxy has not been deployed or given the Vercel `API_ORIGIN`.
- The current in-memory Express rate-limit counters are isolated per Vercel
  function instance; use a shared rate-limit store or edge protection before
  relying on them as global authentication throttles.
- Live tenant isolation has not been exercised.
- Full browser file workflows and app-level authorization have not yet been
  exercised through the deployed API.
- Neon owner credentials are accepted for initial hosting but remain an
  elevated-privilege risk.

Medium:

- Compatibility adapter should be replaced by direct parameterized SQL over time.
- Local storage fallback must not be used in production.
- Expired-but-not-yet-expired signed download URLs remain usable by whoever
  possesses them.
- The old Supabase account was intentionally not copied; register a new school
  account after the Neon-backed API is live.

Low:

- Existing bundle chunk warning is not migration-blocking.
- Unit-test count and build output are currently healthy.

## 9. Tests passed

- Full server/client suite: 121 tests, 121 passed, 0 failed, 0 skipped,
  including Cloudflare proxy, live Neon database, and live Neon storage tests.
- Live Neon integration suite: 2 passed, 0 failed, covering adapter queries,
  RPC transport/types, sessions, and concurrent pooled connections.
- Vite production build passed (with the existing large-chunk warning).
- Local Express server started against Neon and `/api/health` returned
  `status=ok` with `database=postgresql`; this used development configuration,
  not the Cloudflare deployment.
- Node syntax checks passed for adapter, storage, integration tests, and data
  migration script.
- Vite build passed. Wrangler dry-run was attempted but could not complete
  because npm registry access failed with `ECONNRESET`; no Worker deployment
  was attempted.
- `npm run neon:migrate` completed idempotently and skipped all 30 migrations
  already recorded on the staging branch.
- Live Neon schema migration and verification passed: 30/30 migrations,
  schema inventory and selected SQL smoke tests on PostgreSQL 17.12.
- The live PostgreSQL tests used `aceedu_owner`; there is no live
  full app workflow test yet.
- Live Neon Object Storage lifecycle and CORS-preflight checks passed; no
  browser app upload or download has been tested yet.

## 10. Hosting steps still required

1. Import the repository into Vercel as an Express project. Set the pooled
   `DATABASE_URL`, `APP_ORIGIN=https://aceedu-mvp.theacesmadeit.workers.dev`,
   `TRUST_PROXY=true`, `SESSION_SECRET`, and `OBJECT_STORAGE_*` settings from
   the ignored local `.env`. Do not set migration or source database URLs on
   the running API. Set the Function region near Neon (Frankfurt, `fra1`).
2. Verify the Vercel API's `/api/health` returns PostgreSQL JSON.
3. Set Cloudflare Worker `API_ORIGIN` to the Vercel HTTPS origin and deploy
   `wrangler.json` only when ready to route the current site to Vercel.
4. Verify `/api/health` returns PostgreSQL JSON through both origins, then
   register a new school account in Neon and test login/session persistence.
5. Complete tenant isolation, core workflow, file access, and concurrency
   tests before accepting real school data.

No Supabase source export or record-count validation is required for the
chosen fresh start. The old account remains untouched and cannot be used to
sign in to the new Neon database.
