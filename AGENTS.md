# AceEdu

AceEdu is a school-management SaaS app: a React + Vite client, an Express API, and PostgreSQL (Neon) storage.

## Development Server

- `npm run dev` starts the Express API on port `3001` and the Vite client on port `8443` (Vite proxies `/api` to the API).
- In some environments a Vite dev server may already be running on `$PORT`; the preview URL is served from there and hot reload applies to source edits.
- Copy `.env.example` to `.env` before running anything that imports `server/config.js`. `SESSION_SECRET` must be at least 32 bytes.

## Project Structure

Start with the task-relevant files below. Only follow imports or inspect other files when required.

- `src/main.jsx` - React entrypoint; imports `src/styles/variables.css`, `global.css`, and `responsive.css`, then mounts `src/App.jsx` into `#root`.
- `src/App.jsx` - Top-level page selection, school session lifecycle, and route handling (`/`, `/s/:slug`, `/platform`, admin/portal views).
- `src/pages/HomePage.jsx` - Landing page sections and the `useScrollReveal` hook usage.
- `src/pages/AdminDashboard.jsx` - Main admin workspace; lazily loaded with the other large workspaces.
- `src/hooks/useScrollReveal.js` - IntersectionObserver-based section/card reveals.
- `src/data/` - Client API helpers and data tests.
- `src/components/` - Shared layout (`Header`, `Footer`), UI (`Button`, `Modal`, loaders), and `DashboardPreview`.
- `src/styles/` - Global CSS design tokens (`variables.css`), base/global rules (`global.css`), and breakpoints (`responsive.css`).
- `server/` - Express app, routes, models, database adapter, validation, storage, and tests.
- `neon/` - Canonical PostgreSQL migrations for the current Neon database (`neon/README.md` explains migration commands).
- `supabase/migrations/` - Audited source SQL migrations from the previous Supabase setup; keep for reference.
- `public/` - Static assets, including legacy EIS portals under `public/eis-portals/`.
- `index.html`, `vite.config.js`, `package.json` - Vite HTML shell, config (with `@` alias to `src`), and scripts/dependencies.

## Dependencies

- Runtime: React 19, React DOM 19, Express 5, `pg` (Neon PostgreSQL), `express-session`, `helmet`, `express-rate-limit`, `bcryptjs`, `qrcode`, `lucide-react`, `@aws-sdk/client-s3`, `@aws-sdk/s3-request-presigner`.
- Build tooling: Vite 8, `@vitejs/plugin-react`, `concurrently`.
- Formatting: `oxfmt`.
- There is **no Tailwind CSS and no TypeScript** in this project. Do not add Tailwind utility classes or `.ts`/`.tsx` files.

## Styling

This project uses **traditional CSS** (plain `.css` files with class-name selectors and CSS variables), not Tailwind.

- Design tokens live in `src/styles/variables.css`; base/global rules and keyframes live in `src/styles/global.css`; responsive breakpoints live in `src/styles/responsive.css`.
- Component and page styles live next to their JSX files (for example `src/pages/HomePage.css`, `src/components/layout/Header.css`).
- Reuse existing CSS variables (`--color-navy`, `--color-cyan`, spacing/radius tokens) and existing breakpoints (`768px`, `1024px`, `1100px`) instead of adding new systems.
- Scroll animations use the `.reveal` / `.reveal-stagger` classes and the `useScrollReveal` hook, and respect `prefers-reduced-motion`.

## Design and UI skills

These skills are installed globally at `~/.agents/skills/`. Load the relevant one with the skill tool before starting frontend work; do not wait for the user to invoke it by name.

- `impeccable` — default lead for designing, redesigning, shaping, or polishing any frontend surface. Run its setup/context step and read its craft-floor reference before editing UI.
- `better-interface` — use for a full interface review or audit; it routes into `better-accessibility`, `better-layout`, `better-writing`, `better-typography`, `better-colors`, `better-ui`, and `better-motion`.
- `emil-design-eng` — use for interaction and component feel: press/hover/focus states, transitions, popover/tooltip timing, gestures, drag/swipe, and micro-interaction polish.

Narrower skills (`animate`, `better-*`, `mobile-native`, `gestures`, `fix-layout-shift`, `review-animations`, `interrupt-ui`) may be loaded when they match the task more closely. Use `interface-review` for change-scoped review of uncommitted work or a branch; `better-interface` is for reviewing a whole screen, flow, or repository.

Skills guide the work, but this project's rules still apply: plain CSS with existing tokens and breakpoints, no Tailwind or TypeScript, preserve desktop behavior, and respect `prefers-reduced-motion`. If a skill is unavailable in the current environment, fall back to the conventions in this file.

## Commands

- `npm run dev` - API + client development servers.
- `npm run build` - Production Vite build.
- `npm run test:server` - Node test runner for `server/**/*.test.js` and `src/**/*.test.js`.
- `npm start` - Start the Express server (serves the built client in production).
- `npm run neon:migrate` / `npm run neon:migrate-data` - Apply Neon migrations / copy data (requires `.env` database URLs).

## Code quality

- Use double quotes for strings containing apostrophes (`"We're here to help"`), or escape them in single-quoted strings. An unescaped apostrophe in a single-quoted string breaks the build.
- Ensure JSX tags are closed and braces are balanced.
- Export components as default exports.

## Existing-account and data continuity

- For portal, authentication, enrollment, or account-model changes, trace the effect on already registered students, parents, teachers, and existing portal accounts—not only newly created records.
- Include a safe, idempotent migration or backfill when existing database rows need new fields, links, or formats. Preserve valid credentials and access unless a deliberate, user-approved security change requires otherwise.
- Keep stored data, API models, account linking, and portal behavior consistent. Do not leave legacy records silently unsupported or require re-registration as a substitute for migration.
- Verify both new-account and existing-account behavior, and document any manual migration or deployment step that is required.
