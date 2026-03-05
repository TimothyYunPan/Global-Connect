# Authentication Setup (Supabase)

## 1. Enable Providers

In Supabase Dashboard:

1. Go to `Authentication` -> `Providers`.
2. Enable:
   - `LinkedIn (OIDC)` (used as primary sign-in path)
   - `Google`
   - `Email` (Magic Link)

## 2. Redirect URLs

In Supabase Dashboard:

1. Go to `Authentication` -> `URL Configuration`.
2. Set for local development:
   - `Site URL`: `http://localhost:3000`
   - Add Redirect URL: `http://localhost:3000/auth/callback`

## 3. Environment Variables

Use `.env.local`:

```bash
NEXT_PUBLIC_SUPABASE_URL=...
NEXT_PUBLIC_SUPABASE_ANON_KEY=...
SUPABASE_SERVICE_ROLE_KEY=...
```

## 4. Implemented Auth Routes/Pages

- Login page: `app/login/page.tsx`
  - Sign in with LinkedIn (`linkedin_oidc`)
  - Sign in with Google (`google`)
  - Magic link email

- Callback route: `app/auth/callback/route.ts`
  - Handles OAuth code exchange
  - Handles magic link token verification
  - Redirects to `/dashboard`

## 5. Session Management

- Middleware refreshes session cookies:
  - `middleware.ts`
  - `lib/supabase/middleware.ts`
- Client auth state is tracked in app context:
  - `components/app-providers.tsx`

## 6. Current App Behavior

- Unauthenticated users:
  - Can browse public pages.
  - See `Sign in` action in header.
  - Cannot access dashboard content (prompted to log in).

- Authenticated users:
  - Can access dashboard.
  - Can start mentor onboarding from header.
  - Can sign out from header.
