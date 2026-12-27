# Neon PostgreSQL migrations

Generated migrations live in `neon/migrations/` and are converted from the
audited Supabase SQL migration files.

Supabase-specific RLS grants, Supabase role names, and Storage bucket seed rows
are intentionally omitted. Authorization is implemented in the Express
application and service session state.

## Environment variables

- `DATABASE_URL`: pooled Neon application connection.
- `MIGRATION_DATABASE_URL`: direct Neon connection for migrations.

Never commit either URL.

## Commands

- `npm run neon:generate-migrations`: regenerate standalone migrations after
  reviewing changes to `supabase/migrations/`.
- `npm run neon:migrate`: apply pending migrations transactionally to the
  migration branch.

Before applying migrations:

1. Confirm the direct URL points to the `schema-migration` branch and database
   `aceedu`.
2. Confirm the migration is not being run against the original Supabase database.
3. Confirm no destructive SQL is present.
