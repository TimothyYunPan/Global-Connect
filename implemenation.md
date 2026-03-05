# Product Specification: Global Bridge

## 1. Executive Summary

**Concept:** A minimalist, high-trust mentorship platform connecting international students and professionals through "Lived Experience Pathways."
**Target Audience:** Primarily Chinese and Taiwanese professionals/students navigating global career moves (e.g., TW/CN ➔ US, UK, JP).

---

## 2. Visual Identity & Design System

- **Aesthetic:** "Hyper-Minimalist Professional" (The Zen/Quiet Luxury look).
- **Color Palette:**
  - Primary: Jet Black (`#000000`)
  - Background: Pure White (`#FFFFFF`)
  - Secondary/Muted: Slate Gray (`#71717A`)
  - Accents: Light Gray fills (`#F4F4F5`) for hover states.
  - _Constraint:_ No branding colors (remove all green/blue/LinkedIn blue).
- **Typography:** High-quality sans-serif (Inter/Geist). Hierarchy is driven by weight and whitespace, not color.
- **Layout:** Wide centered container (max-width: 1100px) with a 3-column structure.

---

## 3. Role-Based Architecture

To reduce cognitive load, the platform operates in two distinct, togglable workspaces:

### A. Mentee Mode (Default)

- **Focus:** Discovery and Booking.
- **Feed:** A list-style directory of mentors (not cards). Thin `1px` borders between entries.
- **Sidebar:** Minimalist text-filters for Origin Region, Destination Country, Industry, and Language.
- **Action:** Browse "Pathway Timelines" and request coffee chats.

### B. Mentor Mode

- **Focus:** Management and Scheduling.
- **Access:** Unlocked only after completing Mentor Onboarding.
- **Dashboard:** \* "Pending Requests" list.
  - "Upcoming Sessions" overview.
  - "Availability Grid" (7-day calendar view for slot management).
- **Toggle:** A discrete "Switch to Mentee Mode" text-link in the top navigation.

---

## 4. Key Feature Components

### The "Pathway Timeline"

- **Visual:** A thin horizontal line connecting small circular flags.
- **Data:** Shows the journey from Origin (e.g., 🇹🇼 NTU) to Destination (e.g., 🇺🇸 Google).
- **Verification:** A small monochrome checkmark icon for "LinkedIn Verified" pathways.

### The "Become a Mentor" Onboarding

- **LinkedIn Import (Primary):** A one-click sync that auto-populates Name, Role, Education, and Company to minimize "hassle."
- **Manual Entry (Secondary):** A multi-step minimalist form for those who prefer not to use LinkedIn.
- **Pathway Confirmation:** A step where users verify their auto-generated flags (Origin ➔ Education ➔ Destination).

### Professional Calendar

- **Function:** Weekly grid (Mon-Sun).
- **Logic:** Available slots show as subtle gray pills.
- **Intelligence:** Automatically detects and displays the user’s local timezone (e.g., "Showing times in GMT+8").

---

## 5. Implementation Master Prompt (Baseline)

"Build a React application called 'Global Bridge' using Tailwind CSS and Shadcn/UI.

Visuals: Hyper-minimalist monochrome aesthetic. Use a 1100px wide container.

Logic:

1. Implement a Role-Based Toggle (Mentee vs. Mentor).
2. Mentee View: A list directory of mentors with 'Pathway Timelines' connecting flags.
3. Mentor Onboarding: A modal offering 'LinkedIn Profile Import' (simulated) and 'Manual Form Entry'.
4. Mentor Dashboard: A 'Request Management' area and a 'Weekly Availability' calendar.
5. Components: The calendar must allow mentors to toggle slots and mentees to book them.

Mock Data: Include 5-10 pre-existing mentors with pathways like 'Taiwan ➔ US', 'China ➔ UK', and 'HK ➔ Japan' to demonstrate the filtering and minimalist list UI."
