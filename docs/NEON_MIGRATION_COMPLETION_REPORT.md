# AceEdu Supabase to Neon Migration — Completion Report

> **Current execution update:** This report records the original code-migration
> baseline. All 30 schema migrations have since been applied and verified on
> the existing non-production `schema-migration` branch. The application is
> not yet connected, and no source data or files have been transferred. See
> [the current final report](./ACEEDU_NEON_MIGRATION_FINAL_REPORT.md) and
> [production-readiness checklist](./ACEEDU_NEON_PRODUCTION_READINESS.md) for
> live evidence and remaining blockers.

## 1. Files changed

- `server/database.js`: Neon pooled and direct pool configuration, health check,
  connection timeout configuration, and pool shutdown.
- `server/config.js`: PostgreSQL environment configuration.
- `server/app.js`: PostgreSQL session store, PostgreSQL health endpoint, and
  secure local file route.
- `server/index.js`: PostgreSQL startup verification and graceful shutdown.
- `server/session-store.js`: PostgreSQL-backed Express sessions.
- `server/supabase.js`: PostgreSQL compatibility adapter and server-owned signed
  local file storage. The npm Supabase SDK is no longer installed.
- `server/error-logging.js`: database credentials and cookie/token redaction.
- `server/models/RegistrationDocuments.js`: compatible absolute file URL handling.
- `server/scripts/generate-neon-migrations.js`: standalone migration generator.
- `server/scripts/migrate-neon.js`: direct transactional migration runner.
- `server/scripts/migrate-data-neon.js`: guarded source-to-Neon record copier.
- `package.json` and `package-lock.json`: PostgreSQL dependency and migration scripts.
- `.env.example`: PostgreSQL, migration, and source connection variable names.
- `.gitignore`: local file-storage directory ignored.
- `neon/migrations/`: 30 standalone PostgreSQL migration files.
- `docs/SUPABASE_TO_NEON_MIGRATION_INVENTORY.md`: migration inventory.

## 2. Database migrations

All 30 Supabase migration files were converted into standalone PostgreSQL
migrations, excluding Supabase-specific RLS role grants, `storage.buckets`
seed rows, `anon`/`authenticated` roles, and `security definer` definitions.
All 30 were applied to the verified existing Neon staging branch and recorded
in `schema_migrations`. PostgreSQL 17.12 reported 46 public tables, 73
functions, 7 non-internal triggers, 263 constraints, and 154 indexes. The
initial `schools`, `enrollments`, and `sessions` tables remain empty.

No Supabase records or Storage objects have been exported or copied.

## 3. Supabase dependencies remaining

- The `@supabase/supabase-js` package was removed.
- Supabase-specific runtime configuration and session fallback were removed.
- Existing model imports and method names are represented by a PostgreSQL
  compatibility adapter for route preservation. This is a temporary
  implementation boundary rather than a Supabase SDK dependency.
- Source Supabase SQL remains under `supabase/migrations/` as the audited source
  of truth and must not be modified or deleted.

## 4. Tests

- Server test suite: 118 tests, 115 passed, 3 opt-in integration tests
  skipped, 0 failed.
- Vite production build: passed.
- Migration scripts and database adapter: Node syntax checked.
- Selected live Neon SQL smoke tests passed after migration. The opt-in
  application integration suite, source export, feature, session-persistence,
  concurrent-request, and end-to-end tests remain blocked by missing secure
  runtime/source credentials and external storage/deployment access.

## 5. Security findings and improvements

- Database URLs are accepted only through environment variables.
- Error logging redacts database URLs, session secrets, passwords, cookies,
  authorization tokens, and service-role secrets.
- Session IDs and school/portal IDs continue to be checked by server middleware.
- File paths are constrained to approved buckets and local storage roots.
- Signed file URLs are HMAC-signed and expire.
- The data migration script requires explicit confirmation.
- The data migration script refuses to copy into non-empty target tables.
- The data migration script rolls back all changes if a copy or count check fails.
- No destructive migration SQL was found.

Outstanding security work:

- Replace local file storage with an approved durable object store for production.
- Add tenant-aware file authorization at every upload/download endpoint.
- Complete direct parameterized SQL migration for the compatibility adapter.
- Enforce school and member checks in every data operation, not only middleware.
- Configure TLS and secret storage in the production host before deployment.

## 6. Deployment changes required

Deploy the Express API to Vercel separately from the Cloudflare frontend. Set
the pooled `DATABASE_URL`, `SESSION_SECRET` (at least 32 bytes), exact HTTPS
`APP_ORIGIN`, `TRUST_PROXY=true`, and the required `OBJECT_STORAGE_*` values
in Vercel's Production environment. Do not set `MIGRATION_DATABASE_URL` or
`SOURCE_DATABASE_URL` on the runtime function; the direct migration URL is
only for running migrations. Set the Vercel Function region near the Neon
database (Frankfurt, `fra1`). After verifying the Vercel `/api/health`
endpoint, set Cloudflare Worker `API_ORIGIN` to the Vercel HTTPS origin and
deploy the Worker when ready to route the live frontend.

## 7. Outstanding tasks

- Configure separate least-privilege runtime and migration roles, pooled
  `DATABASE_URL`, and direct `MIGRATION_DATABASE_URL`.
- Run the application integration suite and tenant-isolation tests against the
  migrated PostgreSQL 17 staging branch.
- Source records will not be copied; the user chose to start with a fresh
  school account in Neon and leave Supabase untouched.
- Preserve and validate IDs and foreign-key relationships if a future data
  import is explicitly authorized.
- Provisioned private Neon Object Storage; complete browser uploads and
  downloads through the deployed API.
- Run registration, login/logout, roster, curriculum, exam, finance, parent,
  premium, session, concurrency, and teacher/student portal tests.
- Remove the temporary compatibility adapter by converting remaining
  `supabase.from()` calls to direct parameterized PostgreSQL queries.
- Run a staged production cutover and then remove legacy Supabase configuration.

## External blocking status

The staging schema migration is complete. Source export, data transfer,
object-storage setup, application connectivity, and end-to-end external tests
remain blocked by missing secure credentials and infrastructure. Production
Supabase and traffic remain untouched.
