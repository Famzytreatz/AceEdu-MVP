# AceEdu — Design System & UI/UX Guidelines

## 1. Design Direction

AceEdu should have a modern, premium and professional SaaS interface.

The design must communicate:
- Trust.
- Clarity.
- Intelligence.
- Efficiency.
- Reliability.

The interface should feel like a thoughtfully designed school management product, not a generic AI-generated dashboard.

## 2. Visual Identity

### Primary Color
Navy Blue: #0F172A

Use for:
- Primary navigation.
- Headings.
- Sidebar backgrounds where appropriate.
- Strong brand elements.

### Secondary Color
Cyan: #06B6D4

Use for:
- Primary interactive elements.
- Active navigation indicators.
- Selected states.
- Brand accents.

### Supporting Colors
- Light Cyan: #ECFEFF
- Dark Navy: #020617
- White: #FFFFFF
- Background: #F8FAFC
- Surface: #FFFFFF
- Border: #E2E8F0
- Secondary Text: #64748B

These are proposed design tokens. Preserve existing approved brand colors where they differ.

### Semantic Colors
- Success: #16A34A
- Warning: #D97706
- Error: #DC2626
- Information: #2563EB

Use semantic colors only to communicate meaningful statuses.

## 3. Typography

Use a clean, modern sans-serif typeface.

Preferred fonts:
- Inter
- Plus Jakarta Sans
- System sans-serif fallback

Avoid unnecessary font families.

### Typography Scale
- Page title: 28–32px, semibold or bold.
- Section heading: 20–24px, semibold.
- Component heading: 16–18px, semibold.
- Body text: 14–16px, regular.
- Supporting text: 12–14px, regular.
- Table headers: 12–14px, medium.

Maintain strong contrast and readable line heights.

Avoid oversized headings in administrative interfaces.

## 4. Layout System

Use a consistent spacing system:

4px, 8px, 12px, 16px, 24px, 32px, 48px, 64px.

Maintain:
- Consistent page margins.
- Predictable alignment.
- Balanced whitespace.
- Clear separation between sections.
- Consistent component dimensions.

Avoid placing every element inside a card.

Use tables, structured lists, sections and panels when appropriate.

## 5. Dashboard Layout

### Desktop
- Persistent sidebar navigation.
- Main content area.
- Compact top navigation bar.
- Clear page title and contextual actions.
- Responsive content grid.

### Sidebar
- AceEdu brand identity.
- Organized navigation groups.
- Consistent line icons.
- Clear active navigation state.
- User profile area.
- Collapsible behavior where appropriate.

### Main Content
- Page heading.
- Relevant page description when necessary.
- Primary action.
- Important statistics.
- Operational content.
- Recent activity.

Avoid overcrowding the dashboard with decorative statistics.

## 6. Component Design

### Buttons
Primary buttons should use the brand accent with accessible text contrast.

Secondary buttons should use subtle borders or neutral backgrounds.

Buttons must include:
- Hover state.
- Focus state.
- Active state.
- Disabled state.
- Loading state where relevant.

Avoid excessive shadows and pill-shaped buttons everywhere.

### Cards
Use cards only when grouping related information.

Preferred characteristics:
- Subtle borders.
- Restrained shadows.
- Consistent padding.
- Moderate corner radius.
- Clear internal hierarchy.

Do not use glowing borders or unnecessary gradients.

### Tables
Tables should be optimized for school records.

Include where appropriate:
- Search.
- Filters.
- Clear column headings.
- Pagination.
- Status indicators.
- Row actions.
- Empty states.
- Loading states.

Maintain readable row spacing and responsive behavior.

### Forms
- Clearly labeled inputs.
- Consistent input heights.
- Helpful validation messages.
- Visible focus states.
- Logical field grouping.
- Clear submit and cancel actions.

### Modals
- Clear title.
- Concise supporting text.
- Accessible close button.
- Organized form fields.
- Consistent action placement.
- Keyboard accessibility.

Preserve existing registration, login and demo modals.

## 7. Iconography

Use a consistent line-icon style.

Avoid mixing:
- Filled and outlined icons without purpose.
- Different icon families.
- Emojis as interface icons.

Reuse existing project icons where possible.

Preserve the existing AceEdu logo and graduation-cap identity.

## 8. Landing Page

The landing page should communicate the product's value immediately.

Prioritize:
- Clear hero messaging.
- Strong typography hierarchy.
- Product-focused visuals.
- Meaningful feature sections.
- Clear calls to action.
- Consistent brand identity.

Avoid:
- Generic floating decorative cards.
- Random gradient backgrounds.
- Excessive glow effects.
- Meaningless illustrations.
- Repetitive three-card sections.
- Unnecessary animated backgrounds.

## 9. User Experience

Every interface should make the next action obvious.

Principles:
- Reduce unnecessary clicks.
- Keep navigation predictable.
- Provide feedback after actions.
- Prevent accidental destructive actions.
- Preserve user input when validation fails.
- Provide meaningful empty states.
- Make search and filtering discoverable.

## 10. Motion Design

Motion should improve understanding and interaction.

Use subtle:
- Button transitions.
- Modal entrances.
- Sidebar transitions.
- Dropdown animations.
- Hover feedback.
- Loading indicators.

Suggested durations:
- Microinteractions: 120–180ms.
- Dropdowns: 150–200ms.
- Modals: 200–250ms.
- Layout transitions: 200–300ms.

Prefer transform and opacity animations.

Respect prefers-reduced-motion.

Do not animate every element.

## 11. Responsive Design

Design for:
- Mobile.
- Tablet.
- Laptop.
- Desktop.

Mobile requirements:
- Collapsible navigation.
- Accessible touch targets.
- Responsive forms.
- Adaptable tables.
- No unintended horizontal overflow.
- Readable typography.

Do not simply shrink the desktop layout.

## 12. Accessibility

- Maintain sufficient text contrast.
- Provide visible keyboard focus.
- Use semantic HTML.
- Associate labels with inputs.
- Provide accessible names for icon buttons.
- Support keyboard navigation.
- Do not rely on color alone to communicate status.

## 13. Anti-AI-Slop Rules

Do not introduce:
- Excessive gradients.
- Excessive rounded corners.
- Random decorative shapes.
- Unnecessary glassmorphism.
- Repetitive card layouts.
- Oversized dashboard headings.
- Excessive whitespace without purpose.
- Decorative charts with fake data.
- Inconsistent spacing.
- Excessive animation.
- Generic marketing copy.
- Unnecessary visual clutter.

Every visual element must serve a functional or communication purpose.

## 14. Design Consistency

All pages must share:
- Color tokens.
- Typography system.
- Spacing system.
- Button styles.
- Form styles.
- Iconography.
- Border radii.
- Navigation patterns.
- Interaction feedback.

## 15. Technical Design Constraints

Frontend:
- React.
- JavaScript and JSX.
- Traditional CSS.

Do not introduce Tailwind CSS or additional UI libraries without approval.

Reuse existing components and styles where appropriate.

Use CSS custom properties for shared design tokens.

Avoid unnecessary dependencies and duplicated styles.

## 16. Design Quality Checklist

Before completing any design task, verify:

- Brand consistency.
- Visual hierarchy.
- Spacing consistency.
- Responsive behavior.
- Accessibility.
- Component consistency.
- Functional interactions.
- Appropriate motion.
- Empty and error states.
- Preservation of existing functionality.