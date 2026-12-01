# AceEdu redesign audit — Phase 1

Repository: `Famzytreatz/AceEdu-MVP`
Base branch: `main`
Intended working branch: `feature/aceedu-admin-redesign`
Scope: visual redesign while preserving existing behaviour and authentication.

## Repository facts inspected

- React 19 + Vite 8 frontend.
- Express 5 server and Supabase JS client.
- Existing plain CSS design system in `src/styles/`.
- Existing Lucide React icons.
- Existing application routing and school session lifecycle are handled in `src/App.jsx`.
- Admin workspace is a large, stateful component in `src/pages/AdminDashboard.jsx`.
- Admin theme is persisted under `aceedu-admin-theme`; the dashboard defaults to dark unless a saved light preference exists.
- The dashboard already imports `AdminDashboard.css`, `AdminDashboardRedesign.css`, `AdminDashboardPolish.css`, and `PremiumWorkspace.css`.
- Navigation, entitlement checks, registry, enrollment, verification, password reset, export and logout behaviours are implemented in the existing component and must not be replaced with mock data.

## Existing page inventory found under `src/pages/`

### Public and school entry
- `HomePage.jsx` / `HomePage.css`
- `SchoolSpacePage.jsx` / `SchoolSpacePage.css`
- `SchoolPortalPage.jsx` / `SchoolPortalPage.css`

### Admin and school operations
- `AdminDashboard.jsx` / `AdminDashboard.css`
- `AdminDashboardOverview.jsx`
- `RegistrationWorkspace.jsx` / `RegistrationWorkspace.css`
- `SchoolCurriculumSetup.jsx` / `SchoolCurriculumSetup.css`
- `SchoolSettings.jsx` / `SchoolSettings.css`
- `AcademicRecords.jsx`
- `FinanceWorkspaceRedesigned.jsx` / `FinanceWorkspaceRedesigned.css`

### Premium operations and portals
- `PremiumWorkspace.jsx` / `PremiumWorkspace.css`
- `PremiumOperations.jsx` / `PremiumOperations.css`
- `PremiumAcademicSetup.jsx` / `PremiumAcademicSetup.css`
- `ParentPortalWorkspace.jsx`
- `ReportsAnalyticsWorkspace.jsx`

### Platform
- `PlatformConsole.jsx` / `PlatformConsole.css`

## Admin Dashboard architecture observed

- `AdminDashboard.jsx` owns active-view navigation, school-scoped data loading, entitlement state, enrollment forms, registry actions, QR generation, password resets, exports, theme preference and logout.
- `AdminDashboardOverview.jsx` renders the overview and receives live dashboard, entitlement and action props.
- Feature workspaces are mounted conditionally from the admin shell.
- Premium navigation is gated by the live entitlement and implemented-view set.
- The dashboard supports both light and dark themes.
- Mobile navigation is a two-row horizontally scrollable dock.

## Risk controls

1. Keep `src/App.jsx` routing and school-session resolution unchanged.
2. Keep `src/data/api` calls, request payloads, response handling and backend routes unchanged during visual work.
3. Do not alter Supabase migrations, RLS policies, authentication, cookies, session secrets or school scoping as part of the UI redesign.
4. Keep Premium navigation entitlement checks intact.
5. Preserve loading, error, empty, success, disabled and confirmation states.
6. Preserve accessible labels, keyboard operation, focus visibility and reduced-motion support.
7. Avoid hard-coded school names, student records, statistics or fake API responses.
8. Apply changes incrementally and run `npm run build` plus server tests after each meaningful batch.

## Phase 1 implementation

`src/pages/AdminDashboardExperience.css` is an additive presentation layer imported after the existing dashboard styles. It refines:
- shared dashboard theme tokens,
- desktop sidebar and active navigation,
- topbar and search focus treatment,
- dashboard hero, metric cards and panels,
- light-theme contrast,
- keyboard focus and disabled states,
- tablet/mobile spacing and the mobile navigation dock,
- reduced-motion behaviour.

No React business logic, API code, authentication flow or database schema is changed in this phase.

## Next audit tasks

- Trace every active-view render branch in `AdminDashboard.jsx` and map it to its workspace component.
- Inspect each page's JSX and stylesheet together before editing it.
- Identify duplicate/overlapping CSS selectors and consolidate only after visual regression checks.
- Add route-level and interaction smoke tests where current test infrastructure permits.
- Complete the Admin Dashboard before applying its design tokens to public pages and role portals.
