# Global Bridge

Global Bridge connects mentees with mentors from the Chinese-speaking diaspora who have already studied or built a career abroad. Mentees search by pathway, industry, and language, read a mentor’s timeline, then book a time.

## Home

The home page introduces the three steps: search by pathway, explore timelines, and book a session.

![Home](docs/screenshots/home.png)

## Sign in

Sign in with Google or an email magic link. Booking, the dashboard, and profile editing require an account.

![Sign in](docs/screenshots/login.png)

## Discover mentors

Discover is split into two lanes: Study / Admissions and Career / Jobs. A mentor who offers both appears as two listings, the same person with a different focus.

Search by name, company, or tag, and filter by origin, destination, industry, and language.

![Discover mentors](docs/screenshots/discover.png)

![Filters](docs/screenshots/filters.png)

## Mentor profile and pathway

Each mentor has a pathway. A flag marks a change of country, with school, work, and the arrival month underneath. The page also lists experience, an about section, and expertise.

![Mentor pathway](docs/screenshots/pathway.png)

## Booking

The next two weeks are shown in the mentee’s device timezone. Shaded cells can be booked.

![Open slots](docs/screenshots/availability.png)

Choosing a cell asks for the mentee’s current stage (study and career each have their own stages), a meeting link, and what they want to discuss. The stage inserts a suggested outline into the message.

![Booking request](docs/screenshots/booking.png)

The request is sent from a payment screen. Mentors set a session price in USD on their profile. Paying confirms the booking and does not charge a card. If no price is set, the button reads “Confirm request” instead.

![Payment](docs/screenshots/payment.png)

## Dashboard

The mentee dashboard has Sent, Inbox, and Finished. With no requests yet, it links straight to finding a mentor.

![Mentee dashboard](docs/screenshots/dashboard.png)

Mentor mode covers upcoming sessions, new requests, open availability, and finished sessions. Either side can leave one message during the slot, cancel with a reason, and confirm whether the session happened.

## Become a mentor

After signing in, a mentor fills in a name, education, work, which tracks to offer (study, career, or both), and a preferred meeting platform. The pathway is ordered by start month, and a flag appears when the country changes.

![Become a mentor](docs/screenshots/become-mentor.png)

## Profile

Mentees can update their display name, interface language, bio, origin, and destination.

![Profile](docs/screenshots/profile.png)

## Language and night mode

The header switches the interface between English and Chinese.

![Chinese interface](docs/screenshots/zh.png)

The moon button turns on night mode. Colors ease over about half a second, and the choice stays in this browser. The sun button returns to light mode.

![Night mode](docs/screenshots/night.png)

## Run locally

Node.js and pnpm are required.

```bash
pnpm install
cp .env.example .env.local
pnpm dev
```

Fill `.env.local` with the Supabase URL, anon key, and service role key. The dev server runs at [http://localhost:3000](http://localhost:3000).
