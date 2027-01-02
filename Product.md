# AceEdu — Product Requirements

<!-- impeccable:product-schema 1 -->

## Platform

web

## Positioning

A multi-tenant school-management workspace built around the daily operating rhythm of Nigerian schools: school-scoped student, teacher, class, attendance, and results records in one workspace instead of disconnected paper registers and spreadsheets.

## Operating Context

School owners, administrators, and teachers work in web browsers on desktop and mobile. Each registered school gets an isolated workspace with its own administrators, staff, students, classes, and academic records. Typical daily work includes registry entry, marking attendance registers, organizing class groups, recording assessment scores, publishing results, and sharing school-specific access details for student, teacher, and parent portals. Platform operators manage school accounts separately from school workspaces.

## Evidence on Hand

- Illustrative landing-page data lives in `src/data/siteContent.js`; previews are clearly labeled sample data, not live school records.
- Product requirements and design rules live in `Product.md` and `Design.md`.
- Database migrations live in `neon/` and `supabase/migrations/`; operational notes are in `docs/`.
- Legacy EIS portal reference files live under `public/eis-portals/`.
- No real testimonials, customer logos, pricing claims, or performance benchmarks are documented; do not fabricate them.

## 1. Product Overview

AceEdu is a multi-tenant school management SaaS platform designed to simplify academic and administrative operations through one centralized digital workspace.

The platform enables schools to manage students, teachers, attendance, records and administrative activities efficiently.

Each registered school operates within its own independent workspace.

## 2. Product Vision

To become a reliable, accessible and scalable school management platform that simplifies everyday school operations.

## 3. Product Mission

To help schools reduce manual administrative work, improve record management and provide better visibility into academic operations.

## 4. Target Audience

### Primary Users
- School owners
- School administrators
- Teachers

### Secondary Users
- Administrative staff
- Platform administrators

## 5. Problems We Solve

- Manual and paper-based record management.
- Scattered student and staff information.
- Inefficient attendance tracking.
- Difficulty monitoring school operations.
- Poor organization of academic records.
- Time-consuming administrative processes.

## 6. Product Architecture

AceEdu operates as a multi-tenant SaaS platform.

Each school should have:
- An independent school workspace.
- Its own students and teachers.
- Its own attendance records.
- Its own administrative dashboard.
- Access to its own school data only.

School data must remain isolated between tenants.

## 7. User Roles

### School Administrator
Responsible for managing school operations.

Capabilities:
- Manage student records.
- Manage teacher records.
- Monitor attendance.
- Access school statistics.
- Manage school staff.
- Access administrative tools.

### Teacher
Responsible for assigned academic activities.

Proposed capabilities:
- View assigned students.
- Record attendance.
- Access relevant academic information.

### Platform Administrator
Responsible for managing the overall AceEdu platform.

Proposed capabilities:
- Manage registered schools.
- Monitor platform operations.
- Manage school account status.

Final permissions must be approved by the development team.

## 8. MVP Features

### Authentication
- School registration.
- Administrator login.
- Authentication state management.

### School Dashboard
- Total students.
- Total teachers.
- Attendance overview.
- Recent administrative activities.
- Quick access to essential actions.

### Student Management
- Register students.
- View student records.
- Edit student information.
- Search and filter students.
- Archive student records.

### Teacher Management
- Register teachers.
- View teacher records.
- Edit teacher information.
- Manage teacher status.

### Attendance Management
- Record student attendance.
- View attendance history.
- Filter attendance records.
- Display attendance summaries.

### Staff Management
- View school staff.
- Manage staff information.
- Display staff roles.

### Public Website
- Product landing page.
- School registration modal.
- Login modal.
- Book a demo modal.

## 9. Core User Journeys

### School Registration
Landing page → Register → School details → Account creation → Dashboard.

### Administrator Login
Landing page → Login → Authentication → Dashboard.

### Student Registration
Dashboard → Students → Add student → Enter details → Save → Updated student list.

### Attendance Recording
Dashboard → Attendance → Select class or students → Record attendance → Save.

### Teacher Management
Dashboard → Teachers → Add teacher → Enter details → Save.

These journeys are proposed and must be checked against the existing implementation.

## 10. Product Personality

AceEdu should feel:
- Professional.
- Trustworthy.
- Modern.
- Organized.
- Efficient.
- Approachable.
- Easy to learn.

## Product Principles

- Clarity over decoration.
- Simplicity over unnecessary complexity.
- Efficiency over excessive interactions.
- Consistency across all modules.
- Mobile accessibility.
- Meaningful feedback for user actions.
- Privacy and school data isolation.

## 12. MVP Boundaries

Prioritize essential school management workflows.

Do not introduce the following without team approval:
- Payment processing.
- Payroll management.
- Parent portals.
- AI-powered grading.
- Advanced learning management systems.
- Complex financial accounting.
- Additional subscription infrastructure.

## 13. Success Criteria

The MVP should allow a school administrator to:

- Register a school.
- Log into its workspace.
- Register and manage students.
- Register and manage teachers.
- Record attendance.
- View essential school statistics.
- Navigate the platform without confusion.

## 14. Future Development

Potential future modules may include:
- Examination management.
- Result processing.
- Timetables.
- Parent portals.
- School fees management.
- Notifications.
- Advanced analytics.

These are future possibilities, not approved MVP requirements.

## Accessibility & Inclusion

The interface should maintain readable contrast, visible keyboard focus, semantic HTML, labeled form controls, accessible names for icon buttons, keyboard-operable dialogs and navigation, status communication that does not rely on color alone, and support for `prefers-reduced-motion`.