# Supabase to Neon PostgreSQL Migration Inventory

## Phase 1 status

The repository audit is complete for application source, server models/routes,
SQL migrations, tests, configuration, authentication, sessions, and storage.
The remaining external work requires Neon and source-database credentials.

## Repository scope

- Frontend: Vite and React in `src/`.
- Server: Express in `server/`.
- Database migrations: `supabase/migrations/`.
- Static portal assets: `public/eis-portals/`.
- Generated and vendor directories: `dist/`, `node_modules/`, and the duplicate
  `EIS-WEBSITE - Copy/` area were not modified.

## SQL migration inventory

There are 30 migration files, from `20261021000000_initial_schema.sql` through
`20261209040000_class_level_promotions.sql`.

The migrations define:

- School and enrollment records.
- Session storage.
- Academic years, terms, classes, subjects, rosters, attendance, and assessments.
- Finance items, accounts, and payments.
- Parent accounts and student links.
- Portal classroom posts and examinations.
- Platform operators and premium entitlements.
- Registration forms, versions, submissions, fields, events, and documents.
- Subject pathways and subject choices.
- School slugs, public IDs, short names, and access codes.
- Legacy EIS users, messages, content, exams, and attempts.

The SQL also contains PostgreSQL functions and triggers for:

- School identity and slug generation.
- Entitlement and verification workflows.
- Academic year and roster operations.
- Attendance and assessment results.
- Portal exam lifecycle.
- Parent/sibling matching.
- Registration publishing and document limits.
- Subject requests and pathway decisions.
- Student promotion and curriculum presets.

## Supabase-specific dependencies

The Supabase-specific areas are concentrated in:

- `server/supabase.js`: Supabase client and startup health check.
- `server/config.js`: Supabase URL and service-role key validation.
- `server/app.js`: Supabase-backed session store.
- `server/session-store.js`: Supabase reads, writes, touches, and cleanup.
- Server models and routes: direct `from()` table queries and `rpc()` calls.
- `server/models/SchoolClassroom.js`: Supabase Storage uploads and downloads.
- `server/models/RegistrationDocuments.js`: Supabase Storage uploads/downloads.

Supabase-specific SQL patterns include:

- `storage.buckets` seed rows for `school-classroom-files` and
  `aceedu-registration-documents`.
- `anon`, `authenticated`, `service_role`, and Supabase role grants.
- RLS enablement on application tables.
- `security definer` functions where the original Supabase function relied on
  service-role execution.

RLS enablement is not sufficient for standalone PostgreSQL authorization:
the Express backend will continue to enforce school and role isolation through
authenticated session state and parameterized SQL.

## Authentication and authorization

- School administrators authenticate with bcrypt password hashes.
- Student, teacher, and parent portal members authenticate by credentials,
  access PINs, or password hashes.
- Platform operators use separate session state and authorization.
- Express sessions are stored in the `sessions` table.
- School middleware verifies session school IDs against the database.
- Portal middleware verifies member identity and role against the database.
- Premium middleware verifies entitlement server-side.

Security-sensitive follow-up:

- Never trust a client-supplied `school_id` without session/authorization
  verification.
- Replace direct model trust in service methods with explicit tenant guards.
- Keep password and session secrets out of source and `.env` commits.

## File storage

There are two private Supabase Storage buckets:

- `school-classroom-files`, 5 MB limit.
- `aceedu-registration-documents`, 15 MB limit.

The standalone implementation must use the existing file metadata tables and
replace object-storage calls with a secure server-owned file strategy or an
approved external object store. Download paths must re-check tenant and role
authorization.

## Tests

The repository contains 22 application test files under `server/` and `src/`.
No migration test suite or Neon integration test suite exists yet.

Baseline result: `npm run test:server` passed 105 tests with 0 failures.

## Outstanding external requirements

- `DATABASE_URL` for the pooled Neon application connection.
- `MIGRATION_DATABASE_URL` for direct migration/execution access.
- Source Supabase credentials are not needed for schema conversion, but data
  migration requires read/export credentials.
- Credentials must be supplied through the runtime environment or secure secret
  manager, never source files.
- Applying schema changes to the Neon `schema-migration` branch is a migration
  action requiring explicit external access verification.

## Progress completed in this work session

- Added `pg` connection pooling in `server/database.js`.
- Added separate `DATABASE_URL` and `MIGRATION_DATABASE_URL` configuration.
- Added pooled PostgreSQL session storage in `server/session-store.js`.
- Added database startup and `/api/health` database checks.
- Added graceful pool shutdown and credential redaction in error logs.
- Added a direct, transaction-per-migration Neon runner.
- Converted all 30 SQL migrations into `neon/migrations/`.
- Removed Supabase Storage, RLS-role, and role-grant declarations from the
  standalone conversion.
- Added a PostgreSQL compatibility adapter for existing `from()` and `rpc()` model calls.
- Added server-owned local signed file storage so classroom and registration uploads no
  longer depend on Supabase Storage.
- Added `neon:migrate-data` preparation for read-only source export and Neon copy.

## External credential blocker

Work is paused before applying database migrations or migrating source data.
No `DATABASE_URL`, `MIGRATION_DATABASE_URL`, Neon project access, or source
database export credentials are present in the provided environment.

The source migration files remain untouched. No source or target database has
been modified.
