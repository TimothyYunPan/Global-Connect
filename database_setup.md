# Implementation Plan: Global Bridge (MVP to Production)

## 1. Project Overview

**Concept:** A minimalist, role-based mentorship platform for international professionals (primarily TW/CN ➔ Global).
**Stack:** React (Frontend) + Supabase (Backend/Auth) + Vercel (Hosting).
**Estimated Overhead:** ~$15.00 USD/year (Domain name only).

---

## 2. Infrastructure Setup

To keep costs at zero, we leverage the free tiers of industry-standard tools.

| Service                  | Purpose            | Plan         | Cost    |
| :----------------------- | :----------------- | :----------- | :------ |
| **Supabase**             | Database & Auth    | Free Tier    | $0      |
| **Vercel**               | Frontend Hosting   | Hobby Tier   | $0      |
| **LinkedIn Developers**  | Profile Import API | Standard     | $0      |
| **GitHub**               | Version Control    | Private Repo | $0      |
| **Namecheap/Cloudflare** | Custom Domain      | Annual Reg.  | ~$15/yr |

---

## 3. Phase 1: Database Schema (SQL)

Run the SQL migration in `supabase/migrations/20260305_init_global_bridge.sql`.

This migration creates:
- Role-driven user profile table (`profiles`).
- Mentor-specific table (`mentor_profiles`).
- Pathway timeline records (`mentor_milestones`).
- Mentor metadata tables (`mentor_languages`, `mentor_tags`).
- Availability slots (`mentor_availability_slots`).
- Session requests (`appointments`).
- RLS enabled with public read policies (safe for the current read-only MVP behavior).

```sql
-- In Supabase SQL editor:
-- copy/paste supabase/migrations/20260305_init_global_bridge.sql
-- then execute
```

## 4. Seed Data

Seed SQL is available at `supabase/seed.sql`. It inserts:
- 2 mentors
- pathway milestones
- tags/languages
- sample availability slots
- sample appointments

```sql
-- In Supabase SQL editor:
-- copy/paste supabase/seed.sql
-- then execute
```

## 5. Environment Variables

Create `.env.local` from `.env.example` and set:

```bash
NEXT_PUBLIC_SUPABASE_URL=...
NEXT_PUBLIC_SUPABASE_ANON_KEY=...
SUPABASE_SERVICE_ROLE_KEY=...
```

Notes:
- Current server API routes use `SUPABASE_SERVICE_ROLE_KEY` for DB reads.
- If vars are missing, app routes transparently fall back to existing local mock data (`lib/data.ts`).

## 6. Code Integrated In This Repo

The following have already been implemented:
- DB client:
  - `lib/supabase/admin.ts`
- DB mapping/fetch logic:
  - `lib/server/database.ts`
- API routes:
  - `app/api/mentors/route.ts`
  - `app/api/mentors/[id]/route.ts`
  - `app/api/appointments/route.ts`
  - `app/api/onboarding/mentor/route.ts` (writes onboarding to DB)
- Frontend wiring to read from DB-backed API (with fallback):
  - `app/page.tsx`
  - `app/discover/page.tsx`
  - `app/mentor/[id]/page.tsx`
  - `app/dashboard/page.tsx`

## 7. Local Setup Commands

```bash
# install new dependency added for DB client
npm install

# run dev server
npm run dev
```

## 8. Next Recommended Steps

1. Add Supabase Auth and map `auth.users.id` <-> `profiles.auth_user_id`.
2. Add write endpoints for:
   - availability slot updates
   - booking request creation
3. Tighten RLS policies from public read to role-aware access as soon as auth is live.
