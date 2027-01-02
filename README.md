# AceEdu

## Run the application

AceEdu uses a Vite React client and an Express API backed by PostgreSQL and
private S3-compatible object storage on Neon.

1. Copy `.env.example` to `.env`.
2. Set a unique `SESSION_SECRET` of at least 32 bytes. On PowerShell you can
   generate one with
   `node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"`.
3. Set `DATABASE_URL` to your pooled Neon connection string and
   `MIGRATION_DATABASE_URL` to the direct (non-pooled) Neon connection string.
4. Set the `OBJECT_STORAGE_*` variables to the private Neon Object Storage
   bucket (required when `NODE_ENV=production`).
5. Run `npm install` (or `npm ci` from the lockfile) and `npm run dev`.

Apply the PostgreSQL migrations to Neon from `neon/migrations/` with
`npm run neon:migrate` before using database-backed features; see
`neon/README.md` for prerequisites. `supabase/migrations/` keeps the audited
pre-Neon SQL migrations as reference only and is used as the source for
`npm run neon:generate-migrations`. `npm run neon:migrate-data` copies records
from a source database into an empty Neon target and requires an explicit
confirmation.

The client runs on port 8443 by default and proxies `/api` requests to the API
on port 3001. The development proxy targets `127.0.0.2` because VS Code may
reserve `127.0.0.1:3001` for port forwarding and respond with HTTP 426 instead
of reaching the local API. Set `API_PROXY_TARGET` only if your API runs at a
different address.

School setup supports Primary, Secondary, and Combined school types. Class
levels are generated from the selected type, while Primary 6 starts optional.
Administrators can nickname classes, configure class subject limits and
compulsory subjects, and review student subject combinations. Students' and
teachers' portal password changes remain school-scoped. Apply the class and
subject choices migration before using these features.

On PowerShell, you can copy the example environment with
`Copy-Item .env.example .env`. Development shows the client even if the API
cannot start yet; account registration and sign-in require a running API,
`DATABASE_URL`, and the Neon migrations applied.

## Cloudflare frontend and API routing

The supplied public Cloudflare URL serves the Vite frontend, but a request to
`/api/health` currently returns the frontend HTML instead of the Express API
health response. `wrangler.json` and `cloudflare/worker.js` now define the
Cloudflare Worker that serves the built frontend and forwards same-origin
`/api` requests to the separate Express host. The Worker forwards the original
browser `Origin` and session cookies, and replaces forwarded-proxy headers
with Cloudflare-derived values. It returns a clear 503 until `API_ORIGIN` is
configured. Deployment has not been run from this checkout.

## Host the Express API on Vercel

Keep Cloudflare hosting the frontend and deploy Express as a Vercel Node.js
Function:

1. Push this project to GitHub and import the same repository into Vercel.
   Set the root directory to the repository root and the framework preset to
   **Express**. The root `index.js` exports the API-only Express app; no Vite
   build or output directory is needed for the API deployment.
2. Add these environment variables to the Vercel **Production** environment:
   - `APP_ORIGIN` = `https://aceedu-mvp.theacesmadeit.workers.dev`
   - `SESSION_SECRET` = a newly generated random value of at least 32 bytes
   - `DATABASE_URL` = the pooled Neon connection string already tested locally
   - `OBJECT_STORAGE_ENDPOINT`, `OBJECT_STORAGE_REGION`,
     `OBJECT_STORAGE_ACCESS_KEY_ID`, `OBJECT_STORAGE_SECRET_ACCESS_KEY`,
     `OBJECT_STORAGE_BUCKET`, and `OBJECT_STORAGE_FORCE_PATH_STYLE` for the
     private S3-compatible bucket (required for production startup)
   - `TRUST_PROXY` = `true`
3. Vercel sets `NODE_ENV` for production deployments. Do not add
   `MIGRATION_DATABASE_URL` or `SOURCE_DATABASE_URL` to the running API; the
   direct migration URL is only needed when applying migrations. Vercel
   supplies the function runtime, so `PORT` is not needed.
4. Deploy the API and check its Vercel origin's `/api/health` endpoint. It
   must return JSON with `status: "ok"` and `database: "postgresql"`.
5. From the repository root, authenticate Wrangler to the Cloudflare account
   that owns `aceedu-mvp.theacesmadeit.workers.dev` with
   `npx wrangler@4 login`. Build the frontend with `npm run build`, then set
   the Worker secret using `npx wrangler@4 secret put API_ORIGIN`. Enter the
   Vercel HTTPS origin (for example, `https://aceedu-api.vercel.app`, without
   a path).
6. Run `npx wrangler@4 deploy` only when ready to route the live Cloudflare
   frontend's `/api` requests to Vercel. Check
   `https://aceedu-mvp.theacesmadeit.workers.dev/api/health` afterward; it
   must return the same PostgreSQL health JSON.

Vercel Functions can have cold starts and plan usage limits; they are not an
always-on server. Choose the Function region closest to the Neon database
(Frankfurt, `fra1`, for the current Neon endpoint). Production file uploads
use signed URLs directly to Neon Object Storage, so file bytes do not pass
through the Vercel function. The current in-memory rate-limit counters are
per function instance, not a shared global limit; configure a shared rate-limit
store or edge protection before relying on them for production throttling.

The existing Neon Free project has Neon Object Storage enabled on its
`schema-migration` branch. A private `aceedu-files` bucket and a branch-scoped
read/write credential have been created. The connection settings are in the
ignored local `.env`; copy the `OBJECT_STORAGE_*` values into Vercel's
environment settings without adding `.env` to Git. The bucket CORS allows only
the current Cloudflare frontend origin and the required file methods/headers.
Neon Free includes up to 5 GB of object storage per project and requires no
credit card; stay within the included quota. See
[Neon Object Storage limits](https://neon.com/docs/storage/overview#limits)
and [Neon pricing](https://neon.com/pricing).

Generate `SESSION_SECRET` locally with
`node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"`
and paste it directly into Vercel's environment settings. Do not send secrets
through chat. The existing Supabase account will not exist in the empty Neon
database; after deployment, use the app's registration flow to create your
school account again.

Before deploying, apply the required Neon migrations as described above. Use
test data while collaborators are testing. Never commit database URLs, object
storage keys, or `SESSION_SECRET`; rotate any credential that has been exposed.
Configure backups, access controls, and monitoring for production data.

## School accounts and data isolation

School registration saves the school and administrator profile from the
existing registration form and signs in the new administrator. Administrator
passwords are stored as bcrypt hashes. The school ID is taken from the
server-side authenticated session; admin API requests do not accept a
client-selected school ID. Every registry query and mutation is scoped to
that session's school. PostgreSQL constraints and indexes enforce unique admin
email and school-scoped registry pagination and access PINs. Database access is
server-only through `DATABASE_URL`; the browser never receives database
credentials. `/api/admin/users` returns
pages of up to 50 entries, and the registry CSV is streamed instead of
buffered as one large response.
Enrollment profile passwords are stored only as bcrypt hashes; passport images
are resized in the browser before being saved with the school-scoped registry
record.

## School Spaces

Each school keeps its existing internal database ID for server-side relations
and authorization. The separate AceEdu school ID is a 32-digit random numeric
identifier generated from a cryptographically random UUID and protected by a
database unique index. It is not the school's official registration number.
The School Spaces migration derives the public slug from the school name and
a short opaque suffix (for example, `bright-future-academy-7f3a9c1b2d4e8a01`);
neither internal database IDs nor the long public school ID are included in
the URL. `20261028130000_school_short_slugs.sql` updates existing slugs and
preserves old addresses as server-resolved aliases. The slug and public ID are
locators, not authorization boundaries. School administrator
sign-in still uses the existing server session, and a sign-in from a
school-specific page is checked against that school's slug on the server.

After applying the migration, open a registered school's path-based entry at
`/s/<slug>` (for local development, for example,
`http://localhost:8443/s/bright-future-academy-7f3a9c1b2d4e8a01`). The registered slug is
returned with the normal school account response. The public lookup
`GET /api/schools/:slug` returns only the school name, slug, and optional HTTPS
logo URL; unknown slugs return 404. The optional `logo_url` column can be
populated with an HTTPS logo URL, but school logo upload/management is not
implemented yet.

School subdomains are not active or configured by this change. Activating
addresses such as `school.<domain>` requires choosing the canonical AceEdu
domain, configuring wildcard DNS for `*.<domain>`, provisioning a matching
wildcard TLS certificate, and configuring the deployment proxy/host routing
to reach this same app. The app currently resolves schools using `/s/:slug`;
host-based resolution must be implemented and verified after those deployment
details are known. Do not configure a DNS wildcard without confirming the
domain and hosting setup.

The branded school entry serves the school administrator sign-in. Student and
teacher members use the shared Premium portal sign-in described below.

The Neon migrations create the PostgreSQL schema; they do not copy records
from an existing database. Use `npm run neon:migrate-data` (or another export
and import process) to move existing school and enrollment data before
retiring the old database.

Run `npm run test:server` for server-side validation, school slug, and database
ID tests. The Premium operations migration adds transactional attendance and
assessment-result saves. Apply it after the academic operations migration
before using those workflows.

With an active permanent Premium plan or approved trial, the school admin
dashboard enables Academic Setup, Attendance, and Academic Records. Attendance
and assessment results are saved through school-scoped database functions.
Other advertised Premium items remain unavailable until their workflows are
implemented; an entitlement does not by itself enable an unfinished portal.

### Student and teacher portals

The path-based school space has one shared student/teacher sign-in:

- `/s/<slug>/portal` — school-branded shared sign-in; the server resolves the
  active student or teacher account from its school-issued PIN and redirects to
  the matching role-specific portal.
- `/s/<slug>/student` and `/s/<slug>/teacher` remain supported as direct
  role-specific entry paths and use the same sign-in flow.

Portal accounts use the enrollment PIN already issued by the school. A
configured password must be supplied; teacher enrollments without a password
cannot sign in, while existing PIN-only student enrollments continue to use
their PIN. The school-scoped unique PIN constraint prevents ambiguous role
resolution. Sign-in is school-slug scoped, rate limited, and
creates a server-side member session; the slug does not determine authorization.
The student and teacher APIs resolve the internal school and member IDs from
that session, require the matching member role, and enforce Premium access on
the server. Teachers can only load or save attendance for classes assigned to
them as class teacher, subject teacher, or through their school class-level
assignment. Students see only their own published results and attendance.
Class-level assignments appear in the teacher classroom even before an
academic-year class exists; posting, attendance, and exams require an academic
class and terms to be configured and linked.

These pages adapt EIS's student identity card, published results, classroom
stream, class roster, teacher posts and attachments, live-class links, exam
builder, timed multiple-choice exam room, and teacher results view to AceEdu's
school-scoped enrollment and academic records. They do not reuse EIS's separate
legacy authentication or APIs, which trust browser-stored identity and do not
enforce AceEdu school isolation. EIS comments, QR sign-in, student messaging,
and other features without an equivalent AceEdu workflow remain unavailable.
Exam answers are saved to the active school-scoped attempt as the student works
and restored when they resume the exam.

The classroom and exam APIs additionally depend on the
`school_classroom_and_exams` Neon migration, which creates school-scoped
content, exams, attempts, and scoring functions (file uploads use private
object storage). The existing portals depend on the
`premium_academic_operations` and `premium_operations_workflows` migrations
being applied successfully for their existing academic functions. The
repository cannot confirm whether these migrations are applied to a hosted
database; applying migrations is an explicit deployment step.

The optional `eis_legacy_schema` migration is for running the standalone EIS
copy only; AceEdu does not use its legacy user, message, content, exam, or
attempt tables. Their setup and legacy-data import notes are in
`EIS-WEBSITE - Copy/README.md`.
