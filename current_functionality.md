# Current Functionality: Global Bridge

## 1. Product Snapshot

**App Type:** Role-based mentorship platform (Mentee + Mentor modes)  
**Primary Stack:** Next.js App Router + React + TypeScript + Tailwind + Shadcn/UI + Supabase  
**Language Support:** English / Chinese toggle (`EN` / `中文`)

---

## 2. What Is Implemented Today

### A. Global Navigation + Mode System

- Sticky top navigation with route-aware links.
- Language toggle is globally available.
- Role switching is available after mentor onboarding is completed.
- Mentor-mode navigation now points to the newly created mentor profile ID (not a hardcoded profile).

### B. Public Pages

- **Home (`/`)**
  - Hero + explanation sections.
  - Featured mentors section now reads from `/api/mentors` (DB-backed), with API fallback behavior handled server-side.

- **Discover (`/discover`)**
  - Mentor list view with search and filters:
    - Origin
    - Destination
    - Industry
    - Language
  - Reads mentors from DB API (`/api/mentors`).
  - Shows explicit loading and load-failure states.
  - In mentor mode, shows a “switch to mentee mode” notice.

- **Mentor Profile (`/mentor/[id]`)**
  - Mentor detail page includes:
    - Profile header
    - Pathway timeline
    - Bio
    - Expertise tags
    - Availability booking grid
    - Similar mentors
  - Fetches mentor by ID from `/api/mentors/[id]`.

### C. Dashboard (`/dashboard`)

- **Mentee view**
  - Sent/received request tabs.
  - Appointment rows with statuses.
- **Mentor view**
  - Requests/upcoming/availability sections.
  - Profile link now uses the created mentor’s actual ID.
- Appointment data is loaded from `/api/appointments`.

---

## 3. Mentor Onboarding (Become a Mentor)

### Implemented UX

- Modal-based multi-step onboarding:
  1. Choose onboarding path (LinkedIn simulation or manual form)
  2. Profile details
  3. Pathway confirmation
  4. Availability selection

### Implemented Data Behavior

- Final submit now writes to Supabase via `POST /api/onboarding/mentor`.
- On successful DB write:
  - Success toast is shown immediately.
  - Created `mentorId` is stored in app context.
  - User is switched to mentor mode.
  - Success CTA routes to `/mentor/{createdMentorId}`.

### DB Writes Performed

- `profiles` row
- `mentor_profiles` row
- `mentor_milestones` rows
- `mentor_availability_slots` rows

---

## 4. Database + API Layer

### Supabase Artifacts

- Schema migration: `supabase/migrations/20260305_init_global_bridge.sql`
- Seed data: `supabase/seed.sql`

### Server DB Access

- `lib/supabase/admin.ts` creates a server Supabase client.
- `lib/server/database.ts` contains read/write database functions.

### API Endpoints

- `GET /api/mentors`
- `GET /api/mentors/[id]`
- `GET /api/appointments`
- `POST /api/onboarding/mentor`

---

## 5. Current Limitations / Known Gaps

1. **No end-user authentication flow yet**
   - No sign-in/sign-up/session-based user identity.
   - Current onboarding write path is server-key based.

2. **Authorization model not complete**
   - User ownership checks and role-based write restrictions are not fully implemented.

3. **Some dashboard/appointment interactions remain UI-simulated**
   - Accept/decline/cancel actions are not fully persisted yet.

4. **Partial fallback/read behavior still exists in some server paths**
   - Useful for local resiliency, but should be tightened for production enforcement.

---

## 6. Environment Requirements

Set these in `.env.local`:

```bash
NEXT_PUBLIC_SUPABASE_URL=...
NEXT_PUBLIC_SUPABASE_ANON_KEY=...
SUPABASE_SERVICE_ROLE_KEY=...
```

---

## 7. Practical End-to-End Flow (Current)

1. User browses mentors from DB-backed APIs.
2. User completes “Become a Mentor”.
3. On submit, onboarding data is written to Supabase.
4. Success toast appears.
5. User can open the newly created public mentor profile via dynamic ID route.
