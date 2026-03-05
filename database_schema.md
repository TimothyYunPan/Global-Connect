# 🛠️ Global Bridge: Database Schema Specification

## 1. Core Enumerations (Enums)

These custom types define the allowed states and categories across the platform to ensure data consistency.

| Enum Name                | Values                                           | Purpose                                         |
| :----------------------- | :----------------------------------------------- | :---------------------------------------------- |
| **`role_type`**          | `mentee`, `mentor`                               | Primary user classifications.                   |
| **`milestone_type`**     | `origin`, `education`, `destination`, `career`   | Categories for the **"Pathway" timeline**.      |
| **`appointment_status`** | `pending`, `confirmed`, `completed`, `cancelled` | Workflow states for **coffee chats**.           |
| **`appointment_type`**   | `sent`, `received`                               | Directional labels for **dashboard filtering**. |

---

## 2. Table Definitions

### A. Identity Layer

#### `profiles` (Core Identity)

_The source of truth for user identity. Linked 1:1 with **Supabase Auth**._

- **`id`**: `uuid` (PK) — Aligned with **`auth.users.id`**.
- **`email`**: `text` (Unique) — Synchronized from **Auth**.
- **`full_name`**: `text` (Required) — Primary display name.
- **`full_name_zh`**: `text` — Display name in **Chinese**.
- **`avatar_url`**: `text` — Link to **Google/LinkedIn profile picture**.
- **`preferred_language`**: `text` (Default: `en`) — **UI language preference**.
- **`role_type`**: `role_type` (Default: `mentee`) — Primary active role.
- **`linkedin_url`**: `text` — Verified **professional profile link**.
- **`created_at` / `updated_at`**: `timestamptz`.

---

### B. Functional Role Layer (Decoupled)

#### `mentee_profiles` (Learning Journey)

_Stores data specific to the user's role as a seeker of guidance._

- **`id`**: `uuid` (PK).
- **`profile_id`**: `uuid` (Unique FK) — Links to **`profiles.id`** (Cascade Delete).
- **`bio`**: `text` — Personal aspirations and **learning goals**.
- **`pathway_origin`**: `text` — User's **starting location**.
- **`pathway_destination`**: `text` — Target **migration/career location**.

#### `mentor_profiles` (Professional Expertise)

_Stores data specific to the user's role as a guide._

- **`id`**: `uuid` (PK).
- **`profile_id`**: `uuid` (Unique FK) — Links to **`profiles.id`** (Cascade Delete).
- **`title` / `company`**: `text` — Current **professional standing**.
- **`origin` / `origin_flag`**: `text` — Background location and **emoji flag**.
- **`destination` / `destination_flag`**: `text` — Current location and **emoji flag**.
- **`industry` / `timezone`**: `text` — Filtering
