# Global Bridge: Current App Functionality

## Overview

Global Bridge is a role-based mentorship platform with:
- Public discovery and mentor browsing
- Authentication (Google, LinkedIn OIDC, Email Magic Link)
- Mentee and Mentor workspace behavior
- Supabase-backed profile, onboarding, and appointment persistence

---

## Authentication

### Implemented
- Unified login page at `/login`:
  - Sign in/up with LinkedIn
  - Sign in/up with Google
  - Email magic link fallback
- OAuth/magic callback route at `/auth/callback`
- Session refresh via middleware
- Global auth state in app provider
- Header reflects auth state

### Behavior
- Logged-out users:
  - Can access public pages
  - See sign-in entry points
  - Are redirected/prompted on protected dashboard flows
- Logged-in users:
  - See avatar dropdown in header (Profile, Dashboard, Sign out)

---

## Role Model

The app uses decoupled role data:
- `profiles`: identity data
- `mentee_profiles`: mentee pathway/bio data
- `mentor_profiles`: mentor professional/public profile data

Users are mentees by default and can unlock mentor mode via onboarding.

---

## Core Pages

### `/`
- Hero and product sections
- Featured mentors loaded from DB-backed API

### `/discover`
- Search + filters for mentors
- List view with pathway data
- DB-backed mentor retrieval

### `/mentor/[id]`
- Public mentor profile
- Pathway timeline, bio, expertise, languages
- Availability grid display + booking UI interaction

### `/dashboard`
- Server-driven data load for identity + appointments + metrics
- Mentee view:
  - Sent/received appointment tabs
  - Cancel action persisted via PATCH endpoint
  - Empty state CTA to discover mentors
- Mentor view:
  - Requests/upcoming/availability sections
  - Role switch where mentor setup exists
- Sidebar identity:
  - Live name/role/stats from DB
  - Interactive username popover with quick bio edit

### `/profile`
- Real profile editor page
- Sections:
  1. Visual Identity (name, bio, language)
  2. Account Settings (email, member since)
  3. Pathway (origin/destination)
- Save uses Server Action + optimistic UI feedback

---

## Mentor Onboarding

Modal flow:
1. Path selection (LinkedIn simulated import or manual)
2. Profile detail confirmation
3. Pathway confirmation
4. Availability setup

On submit:
- Writes onboarding data to Supabase
- Links mentor profile to authenticated user
- Shows success toast
- Stores created mentor id in app state
- Allows navigation to created public mentor page

---

## API Endpoints (Current)

- `GET /api/mentors`
- `GET /api/mentors/[id]`
- `GET /api/appointments` (user-scoped with metrics)
- `PATCH /api/appointments/[id]` (user-scoped status update)
- `POST /api/onboarding/mentor` (authenticated mentor creation/update)

---

## Database Features

### Implemented
- Schema for profiles, mentee_profiles, mentor_profiles, milestones, languages, tags, availability, appointments
- Auth trigger to sync profile identity from `auth.users`
- Role decoupling support
- RLS enabled with owner-focused policies for key write paths

### Current practical model
- Identity is separate from role-specific journey/professional data
- Appointment ownership supports mentee journey linkage

---

## UI/UX Patterns Implemented

- Monochrome minimalist system (Tailwind + Shadcn)
- Language toggle (EN/中文)
- Toast notifications for major actions
- Avatar dropdown in sticky global header
- Responsive desktop/mobile header behavior

---

## Known Gaps / Next Hardening Areas

1. RLS policies should be reviewed and tightened to remove overly broad public-read access where not intended.
2. Remaining simulated flows (parts of mentor availability/session lifecycle) can be fully persisted.
3. Appointment domain model can be expanded (participants, timezone normalization, audit history).
4. Profile fields duplicated between old/new paths should be cleaned up after final migration cutover.
