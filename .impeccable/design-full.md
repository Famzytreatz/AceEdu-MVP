# AceEdu — Design System & UI/UX Guidelines

## Overview

AceEdu is a modern, premium school-management SaaS product: trustworthy, clear, efficient, and approachable — never a generic AI-generated dashboard. Preserve the graduation-cap logo, navy/cyan identity, existing structure, working behavior, tokens, components, and breakpoints.

## Colors

Use `src/styles/variables.css` as the source of truth for product surfaces.

- **Navy** `#0B2D6B`: primary brand, headings, sidebars.
- **Midnight** `#07152D`: footer and dark panels.
- **Cyan** `#00C2F2`: active states, accents, landing highlights.
- **Accent ink** `#066B86`: cyan-family text safe on white.
- **Electric blue** `#397DFF`: gradients and interactive accents.
- **Neutrals**: surface `#F5F8FF`, white `#FFFFFF`, border `#E2E8F0`, text `#15253D`, secondary `#5F6F84`, slate `#475569`.
- **Semantic**: success `#16845B`, warning `#A66C13`, danger `#B33B4B` — real status only.

The landing page uses a night-navy world (`#050A14` background, `#0C1628` surfaces, cyan highlight blocks) with Schibsted Grotesk; admin and portal keep the lighter product tokens. Do not rely on color alone for status. Keep body text ≥4.5:1 contrast and large text ≥3:1 on its actual background.

## Typography

Product font stack: Inter with system sans fallback. Landing page uses self-hosted Schibsted Grotesk. Avoid adding new font families.

- Page title: 28–32px, semibold/bold.
- Section heading: 20–24px, semibold.
- Component heading: 16–18px, semibold.
- Body: 14–16px, regular; supporting text 12–14px; table headers 12–14px medium.
- Landing hero and section headings may run larger with tight tracking; keep administrative interface headings compact.

## Layout

Spacing rhythm: 4, 8, 12, 16, 24, 32, 48, 64px. Use consistent margins, predictable alignment, balanced whitespace, and clear section separation.

Admin desktop: persistent sidebar, compact top bar, page heading with contextual action, statistics and operational content. Avoid overcrowding dashboards with decorative statistics. Use tables, structured lists, and sections rather than wrapping everything in cards. Breakpoints follow the existing CSS (`768px`, `900px`, `1024px`, `1100px`).

## Components

### Buttons
Use `src/components/ui/Button.jsx` and its primary, secondary, and cyan variants. Include hover, focus-visible, active, disabled, and loading states. Avoid excessive shadows and pill buttons everywhere; landing CTAs may use rounded pills.

### Cards and Panels
Use cards only to group related information: subtle borders, restrained shadows, consistent padding, moderate radius, clear hierarchy. No glowing borders or unnecessary gradients. Avoid cards-inside-cards.

### Tables, Lists, and Forms
Tables support search, filters, clear headings, status indicators, row actions, empty/loading states, and responsive scrolling. Forms need visible labels, consistent heights, inline validation, visible focus, clear grouping, and submit/cancel actions.

### Modals and Navigation
Preserve existing registration, login, demo, profile, and admin modal flows: clear title, concise copy, accessible close, focus trap, Escape handling, and focus restoration. Keep navigation predictable with an obvious active state.

### Previews and Illustrations
Landing previews use shared components (`DashboardPreview`, `FeatureScene`) with clearly labeled sample data. Never present sample figures as live school records.

## Landing Page

Communicate value immediately: clear hero, strong hierarchy, product-focused visuals, meaningful features, clear CTAs. Current composition: floating glass pill header, highlighted hero headline, dark dashboard preview, full-width feature stages on gradient backplates, compact feature cards, split role panel, three workflow steps, final CTA, compact footer with outlined wordmark. Avoid filler cards, random gradients, meaningless illustrations, and unnecessary animated backgrounds.

## Motion

Use subtle button transitions, modal entrances, sidebar transitions, dropdowns, hover feedback, and loading indicators: microinteractions 120–180ms, dropdowns 150–200ms, modals 200–250ms, layout 200–300ms. Prefer transform and opacity, respect `prefers-reduced-motion`, and never animate everything.

## Responsive and Accessible Behavior

Support mobile, tablet, laptop, and desktop without simply shrinking desktop. Mobile needs collapsible navigation, 44px touch targets, responsive forms, adaptable tables, readable type, safe-area padding, and no horizontal overflow. Use semantic HTML, labeled controls, accessible names, visible focus, keyboard-operable dialogs, meaningful empty/error states, and reduced-motion support.

## Do's and Don'ts

### Do
- **Do** reuse existing CSS variables, components, breakpoints, and Lucide icons.
- **Do** preserve existing routes, modal flows, authentication, frontend behavior, and backend integration.
- **Do** keep school data scoped and avoid fabricated production data, testimonials, or benchmarks.
- **Do** use semantic HTML and accessible interaction states.

### Don't
- **Don't** add Tailwind CSS, TypeScript, new UI frameworks, or unapproved dependencies.
- **Don't** add excessive gradients, glow, random shapes, oversized dashboard headings, or unnecessary motion.
- **Don't** rely on color alone to communicate status.
- **Don't** use generic marketing copy or replace working functionality without justification.

## Technical Constraints

Frontend is React 19 + JSX with traditional CSS. Tokens live in `src/styles/variables.css`; global and responsive rules in `global.css` and `responsive.css`; component styles sit beside their JSX files. Keep comments useful for beginner developers and avoid duplicated CSS.
