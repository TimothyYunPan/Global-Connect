# Task: Identity Persistence & Modern User Profile System

## 1. Authentication & Database Sync

- Implement a Supabase database trigger to automatically create a row in the 'profiles' table upon Google/LinkedIn sign-up.
- Map 'auth.users.id' to 'profiles.id' and sync 'full_name', 'email', and 'avatar_url' from metadata.
- Ensure the 'Become a Mentor' flow now uses the active 'auth.uid()' instead of a service key.

## 2. Global Navigation: Avatar Header

- Replace the "Sign out" text in the navbar with a Shadcn/UI Avatar and Dropdown Menu.
- Dropdown Options:
  - "Profile" (routes to /profile)
  - "Dashboard" (routes to /dashboard)
  - "Sign Out" (triggers supabase.auth.signOut())
- Display the user's Google avatar image or a minimalist 'AL' initial fallback.

## 3. The Modern Profile Page (/profile)

- Create a dedicated user profile page that fetches real-time data from the 'profiles' table.
- Section 1: Visual Identity. Allow users to update their Name, Bio, and Language Toggle.
- Section 2: Account Settings. Display the linked email and 'Member since' date.
- Section 3: The Pathway. Allow users to manually edit their 'Origin' and 'Destination' countries if not imported via LinkedIn.
- Implementation: Use Server Actions for 'Edit Profile' saves with 'useOptimistic' for instant UI feedback.

## 4. Dashboard Persistence & Logic

- Replace all dummy metrics (Pending, Confirmed, etc.) with 'count()' queries from the 'appointments' table filtered by the current user ID.
- Enable the 'Cancel' button: Implement a PATCH call to '/api/appointments/[id]' to update status to 'cancelled' in the DB.
- Empty State: If no appointments exist, show a "Find your first mentor" CTA button routing to /discover.

---

# Implementation Log (Completed)

## 1. Authentication & Database Sync

- Added migration: `supabase/migrations/20260305_auth_profile_sync_and_user_policies.sql`
  - Added `profiles.email`, `profiles.preferred_language`, `profiles.pathway_origin`, `profiles.pathway_destination`.
  - Added `appointments.mentee_profile_id` with index.
  - Added trigger function `handle_auth_user_created_or_updated()` on `auth.users` insert/update.
  - Trigger now upserts `profiles` with:
    - `id = auth.users.id`
    - `full_name`
    - `email`
    - `avatar_url`
  - Added RLS policies for owner updates/inserts/select on `profiles`.
  - Added owner-based RLS policies for mentor onboarding writes (`mentor_profiles`, `mentor_milestones`, `mentor_availability_slots`).
  - Added owner-based appointment select/update policies (`appointments`).

- Updated onboarding endpoint: `app/api/onboarding/mentor/route.ts`
  - No longer uses service-role flow.
  - Uses authenticated session via `createServerSupabaseClient()` and `auth.getUser()`.
  - Upserts current user profile (`id = auth.uid()`), then upserts mentor profile + milestones + availability.

## 2. Global Navigation: Avatar Header

- Updated `components/site-header.tsx`:
  - Replaced text-based sign-out with Shadcn Avatar + Dropdown Menu.
  - Dropdown now includes:
    - `Profile` -> `/profile`
    - `Dashboard` -> `/dashboard`
    - `Sign out` -> `signOut()`
  - Avatar shows provider image (`avatar_url`/`picture`) with initials fallback.

## 3. Modern Profile Page (/profile)

- Added `app/profile/page.tsx`:
  - Fetches current authenticated user.
  - Loads real profile data from `profiles`.
  - Redirects unauthenticated users to `/login`.

- Added server actions: `app/profile/actions.ts`
  - `updateProfileAction()` updates:
    - `full_name`
    - `bio`
    - `preferred_language`
    - `pathway_origin`
    - `pathway_destination`

- Added client editor: `app/profile/profile-form.tsx`
  - Sections implemented:
    1. Visual Identity (Name, Bio, Language Toggle)
    2. Account Settings (Email, Member Since)
    3. The Pathway (Origin, Destination)
  - Uses `useOptimistic` for immediate UI updates on save.

## 4. Dashboard Persistence & Logic

- Updated appointments API: `app/api/appointments/route.ts`
  - Now filters by current `auth.uid()` through `mentee_profile_id`.
  - Returns server-side DB metrics using `count()` queries:
    - `pending`
    - `confirmed`
    - `completed`
    - `cancelled`

- Added cancel endpoint: `app/api/appointments/[id]/route.ts`
  - PATCH updates appointment status (e.g., `cancelled`) for owner records only.

- Updated dashboard UI: `app/dashboard/page.tsx`
  - Uses metrics returned by DB count queries.
  - `Cancel` button now calls PATCH endpoint and updates UI optimistically.
  - Empty state now includes CTA:
    - `Find your first mentor` -> `/discover`
