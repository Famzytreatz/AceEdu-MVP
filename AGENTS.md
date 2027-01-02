# AceEdu — AI Agent Instructions

## Project Context

AceEdu is a school-management SaaS app: a React + Vite client, an Express API, and PostgreSQL (Neon) storage.

Act as a senior frontend engineer, product designer, and UX engineer. Your responsibility is to improve the product while preserving its existing functionality and architecture.

## Mandatory Project Context

Before implementing any changes:

1. Read `Product.md` at the repo root.
2. Read `Design.md` at the repo root.
3. Inspect the relevant existing source files.
4. Understand the current implementation.
5. Identify reusable components and styles.

Do not invent features that are not approved in `Product.md`. Follow `Design.md` for visual decisions, while preserving existing approved brand colors and working behavior where they differ.

## Technology Stack and Dependencies

Frontend:

- React 19 and React DOM 19.
- JavaScript and JSX.
- Traditional CSS.
- Vite 8, `@vitejs/plugin-react`, and `concurrently` for build tooling.
- Formatting: `oxfmt`.

Backend and data:

- Express 5 on Node.
- PostgreSQL via `pg` (Neon).
- Preserve the existing backend architecture, including the `cloudflare/` worker and `server/` API.

Runtime dependencies: React, React DOM, Express, `pg` (Neon PostgreSQL), `express-session`, `helmet`, `express-rate-limit`, `bcryptjs`, `dotenv`, `qrcode`, `lucide-react`, `@aws-sdk/client-s3`, and `@aws-sdk/s3-request-presigner`.

Do not introduce:

- Tailwind CSS.
- A TypeScript migration.
- New UI frameworks.
- Unnecessary dependencies.

Ask for approval before introducing new packages. There is **no Tailwind CSS and no TypeScript** in this project; do not add Tailwind utility classes or `.ts`/`.tsx` files.

## Development Server

- `npm run dev` starts the Express API on port `3001` and the Vite client on port `8443` (`concurrently` runs `dev:server` and `dev:client`).
- Vite proxies `/api` to `API_PROXY_TARGET`, which defaults to `http://127.0.0.2:3001`. This avoids VS Code reserving `127.0.0.1:3001`; change `API_PROXY_TARGET` only if the API runs elsewhere.
- In some environments a Vite dev server may already be running on `$PORT`; the preview URL is served from there and hot reload applies to source edits. Vite uses `PORT || 8443`, with `strictPort: true`.
- Copy `.env.example` to `.env` before running anything that imports `server/config.js`. `SESSION_SECRET` must be at least 32 bytes.

## Project Structure

Start with the task-relevant files below. Only follow imports or inspect other files when required.

- `Product.md` - Product requirements, target users, approved MVP scope, and product principles.
- `Design.md` - Design system, visual direction, UI/UX guidelines, and anti-AI-slop rules.
- `src/main.jsx` - React entrypoint; imports `src/styles/variables.css`, `global.css`, and `responsive.css`, then mounts `src/App.jsx` into `#root`.
- `src/App.jsx` - Top-level page selection, school session lifecycle, and route handling (`/`, `/s/:slug`, `/platform`, admin/portal views).
- `src/pages/HomePage.jsx` - Landing page sections and the `useScrollReveal` hook usage.
- `src/pages/AdminDashboard.jsx` - Main admin workspace; lazily loaded with the other large workspaces.
- `src/hooks/useScrollReveal.js` - IntersectionObserver-based section/card reveals.
- `src/data/` - Client API helpers and data tests.
- `src/components/` - Shared layout (`Header`, `Footer`), UI (`Button`, `Modal`, loaders), and `DashboardPreview`.
- `src/styles/` - Global CSS design tokens (`variables.css`), base/global rules (`global.css`), and breakpoints (`responsive.css`).
- `server/` - Express app, routes, models, database adapter, validation, storage, and tests. Operational scripts live in `server/scripts/` (`migrate-neon.js`, `migrate-data-neon.js`, `generate-neon-migrations.js`, `create-platform-operator.js`).
- `cloudflare/` - Cloudflare worker and its tests (`worker.test.js`); included in `npm run test:server`.
- `docs/` - Migration, production-readiness, and redesign audit reports kept for reference.
- `neon/` - Canonical PostgreSQL migrations for the current Neon database (`neon/README.md` explains migration commands).
- `supabase/migrations/` - Audited source SQL migrations from the previous Supabase setup; keep for reference.
- `public/` - Static assets, including legacy EIS portals under `public/eis-portals/`.
- `index.html`, `vite.config.js`, `package.json` - Vite HTML shell, config (with `@` alias to `src`), and scripts/dependencies.

## Commands

- `npm run dev` - API + client development servers.
- `npm run build` - Production Vite build.
- `npm run preview` - Preview the production Vite build.
- `npm run test:server` - Node test runner for `server/**/*.test.js`, `src/**/*.test.js`, and `cloudflare/**/*.test.js`.
- `npm run format` - Format the project with `oxfmt`.
- `npm start` - Start the Express server (serves the built client in production).
- `npm run neon:generate-migrations` - Regenerate Neon migrations from `supabase/migrations/` (requires `.env` database URLs).
- `npm run neon:migrate` / `npm run neon:migrate-data` - Apply Neon migrations / copy data (requires `.env` database URLs).
- `npm run create:platform-operator` - Create a platform-operator account (requires `PLATFORM_OPERATOR_EMAIL` and `PLATFORM_OPERATOR_PASSWORD` in the process environment).

## Styling

This project uses **traditional CSS** (plain `.css` files with class-name selectors and CSS variables), not Tailwind.

- Design tokens live in `src/styles/variables.css`; base/global rules and keyframes live in `src/styles/global.css`; responsive breakpoints live in `src/styles/responsive.css`.
- Component and page styles live next to their JSX files (for example `src/pages/HomePage.css`, `src/components/layout/Header.css`).
- Reuse existing CSS variables (`--color-navy`, `--color-cyan`, spacing/radius tokens) and existing breakpoints (`768px`, `1024px`, `1100px`) instead of adding new systems.
- Scroll animations use the `.reveal` / `.reveal-stagger` classes and the `useScrollReveal` hook, and respect `prefers-reduced-motion`.
- Preserve the existing desktop behavior and avoid unintended horizontal overflow on mobile.

## Design and UI Skills

Installed design skills live globally at `~/.agents/skills/`. Load the relevant one with the skill tool before starting frontend work; do not wait for the user to invoke it by name. Use the exact registered skill names available in the environment, and do not claim a skill was loaded if it was not accessible.

- `impeccable` — default lead for designing, redesigning, shaping, or polishing any frontend surface. Run its setup/context step and read its craft-floor reference before editing UI.
- `better-interface` — use for a full interface review or audit; it routes into `better-accessibility`, `better-layout`, `better-writing`, `better-typography`, `better-colors`, `better-ui`, and `better-motion`.
- `emil-design-eng` — use for interaction and component feel: press/hover/focus states, transitions, popover/tooltip timing, gestures, drag/swipe, and micro-interaction polish.

Narrower skills (`animate`, `better-*`, `mobile-native`, `gestures`, `fix-layout-shift`, `review-animations`, `interrupt-ui`) may be loaded when they match the task more closely. Use `interface-review` for change-scoped review of uncommitted work or a branch; `better-interface` is for reviewing a whole screen, flow, or repository.

For Impeccable maintenance, run `impeccable doctor --json` to check setup and hook drift, and `impeccable update` to update the active install. If both a project-local `.opencode` install and the user-level `~/.agents` install exist, updates target the project install unless `--user` is passed; use the matching launcher for doctor checks. On Windows, the global launcher is `~/.agents/skills/impeccable/scripts/impeccable.cmd`.

Skills guide the work, but this project's rules still apply: plain CSS with existing tokens and breakpoints, no Tailwind or TypeScript, preserve desktop behavior, and respect `prefers-reduced-motion`. If a skill is unavailable in the current environment, fall back to the conventions in this file.

## Design Implementation Workflow

Execute these phases sequentially for UI/UX tasks.

### Phase 1 — Impeccable (`impeccable`)

Establish and refine the visual design of AceEdu.

Follow `Design.md` for typography, colors, spacing, layout composition, and component styling.

### Phase 2 — Better Interface (`better-interface`)

Improve usability, navigation, information architecture, accessibility, and user flows.

Preserve the visual identity established in Phase 1.

### Phase 3 — Emil Kowalski (`emil-design-eng`)

Introduce purposeful motion, microinteractions, and transitions.

Preserve the visual design and usability established in previous phases.

### Phase 4 — Validation

- Test desktop and mobile responsiveness.
- Verify accessibility.
- Check existing functionality.
- Run available build checks.
- Review design consistency.

### Skill Execution Rules

- Load each installed skill using its exact registered name.
- Execute the phases sequentially.
- Do not skip phases.
- Do not undo approved improvements from previous phases.
- Request approval before proceeding to the next phase.
- Preserve existing functionality and backend integration.

## Implementation Rules

- Work incrementally.
- Modify only files relevant to the task.
- Preserve existing functionality.
- Reuse existing components and styles where appropriate.
- Avoid unnecessary rewrites.
- Do not replace working code without justification.
- Do not modify backend logic during frontend design tasks.
- Do not alter authentication or database schemas without approval.
- Do not introduce fake production data.
- Do not expose credentials or secrets.

## Design Constraints

Follow `Design.md` as the source of truth for visual decisions.

Preserve:

- AceEdu brand identity.
- Navy blue and cyan color direction.
- Existing logo and graduation-cap identity.
- Existing product structure.
- Existing navigation functionality.
- Existing approved brand colors where they differ from proposed tokens in `Design.md`.

Avoid generic AI-generated interfaces.

Do not add visual effects without a clear purpose.

## Code Quality

- Use readable component names.
- Maintain reusable components.
- Avoid duplicated CSS.
- Use semantic HTML.
- Maintain accessible interactions.
- Keep code understandable for beginner developers.
- Add useful educational comments where necessary.
- Avoid excessive comments explaining obvious syntax.
- Use double quotes for strings containing apostrophes (`"We're here to help"`), or escape them in single-quoted strings. An unescaped apostrophe in a single-quoted string breaks the build.
- Ensure JSX tags are closed and braces are balanced.
- Export components as default exports.

## Existing-Account and Data Continuity

- For portal, authentication, enrollment, or account-model changes, trace the effect on already registered students, parents, teachers, and existing portal accounts—not only newly created records.
- Include a safe, idempotent migration or backfill when existing database rows need new fields, links, or formats. Preserve valid credentials and access unless a deliberate, user-approved security change requires otherwise.
- Keep stored data, API models, account linking, and portal behavior consistent. Do not leave legacy records silently unsupported or require re-registration as a substitute for migration.
- Verify both new-account and existing-account behavior, and document any manual migration or deployment step that is required.

## Project Safety

- Before making substantial changes, inspect the current Git working tree.
- Identify existing uncommitted changes.
- Preserve the team's existing work.
- Never overwrite unrelated changes.
- Do not automatically commit, push, reset, or delete files.

## Approval Process

For major redesigns:

1. Inspect the project.
2. Present the proposed changes.
3. Identify affected files.
4. Wait for approval.
5. Implement approved changes.
6. Validate the result.
7. Summarize modifications.

## Final Response

After completing a task, report:

- Skills used.
- Files modified.
- Design improvements.
- Functional changes, if any.
- Validation performed.
- Remaining issues.

Be transparent about anything that could not be tested.
