# MVC-Style Architecture (Next.js App Router)

## Boundaries
- Views: `app/*` pages + `components/*` render-only UI and client state composition.
- Controllers: `lib/server/controllers/*` orchestrate request validation, auth gating, and service/model calls.
- Models: `lib/server/models/*` contain Supabase table access only.
- Services: `lib/server/services/*` contain business rules and role/onboarding decisions.
- DTOs: `lib/server/dto/*` are zod request/response contracts shared by controllers/routes.

## Route Pattern
- Keep `app/api/*/route.ts` thin:
  - authenticate user/session
  - delegate to controller/service
  - return validated DTO response
- Route handlers can export injectable `handle*` functions for integration-style tests.

## Current Role/Auth Flow
- Source of truth for role resolution: `lib/server/services/role-service.ts`.
- Hydration endpoint: `GET /api/auth/role-state`.
- Mode switch endpoint: `PATCH /api/auth/mode`.
- Client provider consumes resolved role-state and no longer queries role tables directly.

## Contract Policy
- Parse inbound request payloads with DTO schemas.
- Validate success responses against DTO schemas before returning.
- Avoid leaking raw DB row shapes to client payloads.

## Remaining Low-Priority Debt
- Expand DTO coverage and controller extraction for non-critical endpoints (`mentors/*`).
- Add DB-backed end-to-end tests (current tests are integration-style with injected deps).
- Add stricter date/time format validation for appointments if business rules require it.
