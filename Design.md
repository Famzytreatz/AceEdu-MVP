# AceEdu — Design System & UI/UX Guidelines

<!-- impeccable:design-map -->
Don't:
- Don't add Tailwind CSS, TypeScript, new UI frameworks, or unapproved dependencies.
- Don't add excessive gradients, glow, random shapes, oversized dashboard headings, or unnecessary motion.
- Don't rely on color alone to communicate status.
- Don't use generic marketing copy or replace working functionality without justification.
Do:
- Do reuse existing CSS variables, components, breakpoints, and Lucide icons.
- Do preserve existing routes, modal flows, authentication, frontend behavior, and backend integration.
- Do keep school data scoped and avoid fabricated production data, testimonials, or benchmarks.
- Do use semantic HTML and accessible interaction states.
Components (4): Buttons, Cards and Panels, Modals and Navigation, Previews and Illustrations
Map: src/styles/variables.css
Map: src/components/ui/Button.jsx
Full: .impeccable/design-full.md (read a section when you need its detail)

## Colors
- **Navy** `#0B2D6B`: brand, headings, sidebar.
- **Midnight** `#07152D`: footer, dark panels.
- **Cyan** `#00C2F2`: accents, active states, landing highlights.
- **Accent ink** `#066B86`: cyan-family text on white.
- **Electric blue** `#397DFF`: gradients, interactive accents.
- **Neutrals**: white, surface `#F5F8FF`, border `#E2E8F0`, text `#15253D`, secondary `#5F6F84`, landing background `#050A14`.
- **Semantic**: success `#16845B`, warning `#A66C13`, danger `#B33B4B`. Source: `src/styles/variables.css`.

## Typography
Product: Inter; landing: self-hosted Schibsted Grotesk. Page title 28–32px, section 20–24px, component 16–18px, body 14–16px. Keep admin headings compact; landing display headings large with tight tracking.

## Components
Reuse `Button`, `Modal`, `Header`, `Footer`, `DashboardPreview`, `FeatureScene`. Include hover, focus-visible, active, disabled, and loading states; label previews as sample data; preserve modal focus trap, Escape, and focus restoration.
