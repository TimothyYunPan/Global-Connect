# Implementation Guide: Global Bridge Booking System

## Phase 1: Database Schema Expansion (Supabase)

**Goal:** Create a robust structure to handle global timezones and appointment lifecycles.

1. **Update `appointments` Table:**

   - `id`: UUID (Primary Key)
   - `mentor_id`: UUID (FK to `mentor_profiles`)
   - `mentee_id`: UUID (FK to `profiles`)
   - `start_time`: TIMESTAMPTZ (Always store in UTC)
   - `end_time`: TIMESTAMPTZ (Always store in UTC)
   - `status`: TEXT (Enum: `pending`, `confirmed`, `cancelled`, `completed`)
   - `mentee_notes`: TEXT (The "Why" for the meeting)
   - `meeting_link`: TEXT (URL for Zoom/Google Meet)
   - `timezone_id`: TEXT (The mentee's local timezone string, e.g., "Asia/Taipei")

2. **Update `availability` Table:**
   - Ensure slots are stored as recurring rules or specific UTC timestamps to prevent "drift" when users change locations.

---

## Phase 2: The "Inverted Selection" Booking Flow (Frontend)

**Goal:** Capture user intent before forcing authentication.

### Step 1: Public Availability Grid (`/mentor/[id]`)

- **Action:** Fetch mentor availability from `api/mentors/[id]`.
- **Logic:** - Detect browser timezone: `Intl.DateTimeFormat().resolvedOptions().timeZone`.
  - Convert UTC slots from DB to the visitor's local time for display.
- **UI:** Render a 7-day calendar grid (use `react-day-picker` or Shadcn Calendar).
- **Trigger:** When a user clicks a specific time slot, store the selection in local state (`selectedSlot`).

### Step 2: The Auth Gate (Intercepting Selection)

- **Logic:** Check `auth.session`.
- **If Unauthenticated:** - Trigger a Shadcn `Dialog` (Modal).
  - Message: "You've selected [Time] with [Mentor]. Sign in to finalize your booking."
  - Provide Google/LinkedIn Social Login buttons.
  - **Redirect Logic:** Ensure the `next` param in the auth callback returns the user to the same mentor page with the `selectedSlot` persisted in the URL or LocalStorage.

### Step 3: The "Context" Form

- **UI:** Once authenticated, show a small form: "What would you like to discuss?"
- **Action:** Submit `POST /api/appointments` with `mentor_id`, `start_time` (UTC), and `mentee_notes`.

---

## Phase 3: Backend Logic & Conflict Resolution (API)

**Goal:** Prevent double-booking and ensure data integrity.

1. **POST `/api/appointments`:**

   - **Validation:** Check if the requested slot is still "Available" in the `availability` table.
   - **Conflict Check:** Query `appointments` to ensure the mentor doesn't already have a `confirmed` or `pending` appointment at that exact time.
   - **RLS Policy:** Ensure `mentee_id` matches the `auth.uid()`.

2. **PATCH `/api/appointments/[id]`:**
   - Allow Mentors to change status from `pending` to `confirmed` or `cancelled`.
   - Allow Mentees to `cancel` their own appointments.

---

## Phase 4: Global Connectivity (Timezones & Links)

**Goal:** Ensure users actually show up to the meeting.

1. **Timezone Normalization:**

   - Frontend: Use `date-fns-tz` to format strings: `format(date, 'p zzzz', { timeZone: userTimezone })`.
   - Example: "9:00 AM CST (Taipei Standard Time)".

2. **Calendar Integration (ICS):**

   - On the "Success" toast/page, provide a "Add to Calendar" button.
   - Generate an `.ics` file using the `ics` npm package containing the `meeting_link` and UTC times.

3. **Status Notifications:**
   - Implement a simple Supabase Trigger or Edge Function:
     - When `status` changes to `confirmed` -> Send email to Mentee.
     - When new `pending` appointment is created -> Send email to Mentor.

---

## Phase 5: Dashboard Updates (`/dashboard`)

**Goal:** Reflect the appointment state.

- **Mentee View:** - Add a "Meeting Link" button that only becomes active/visible when `status === 'confirmed'`.
  - Add a "Reschedule" button (which simply cancels the current and redirects back to the mentor's profile).
- **Mentor View:**
  - Create an "Inbox" style UI to Accept/Decline pending requests.
