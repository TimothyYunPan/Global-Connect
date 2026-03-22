# MVC Rules for This Project

## Purpose
This project uses a pragmatic MVC-style architecture for Next.js App Router:
- keep UI passive
- keep routes thin
- keep business logic centralized
- keep DB access isolated

## Layer Definitions
- View:
  - `app/*` pages and layouts
  - `components/*` UI and client providers
  - responsibility: render UI and call API endpoints
- Controller:
  - `lib/server/controllers/*`
  - responsibility: request orchestration, auth gating handoff, DTO parse/validation, calling services, response shaping
- Service:
  - `lib/server/services/*`
  - responsibility: business logic and domain decisions
- Model:
  - `lib/server/models/*`
  - responsibility: Supabase/Postgres reads and writes only
- DTO:
  - `lib/server/dto/*`
  - responsibility: zod request/response contracts shared by controllers/routes

## Dependency Direction (Must Follow)
- View -> Route -> Controller -> Service -> Model -> DB
- Allowed:
  - Controller -> Service
  - Controller -> DTO
  - Service -> Model
  - Route -> Controller
- Not allowed:
  - View -> Model
  - View -> Service
  - Service -> Route
  - Model -> Service
  - Model -> View

## Route Rules (`app/api/*/route.ts`)
- Keep handlers thin.
- Do not place business logic in routes.
- Authenticate user/session in route (or delegated controller helper).
- Delegate orchestration to controller.
- Return DTO-validated payloads for success responses.
- Prefer exporting an injectable handler function for route-level tests.

## Controller Rules
- Parse and validate request body/query with DTO schema.
- Handle unauthorized/invalid request paths.
- Call service methods for decisions and workflow.
- Validate outbound success payload with DTO schema.
- Do not perform raw table queries directly when a model exists.

## Service Rules
- Business rules only.
- Must be deterministic where practical.
- Combine signals from multiple models when resolving state.
- No direct HTTP/Next.js response handling.

## Model Rules
- DB access only; no business decisions.
- One model method per clear DB operation.
- Return typed data and DB errors to caller.

## UI/Provider Rules
- Consume resolved data from endpoints.
- No direct role/onboarding table queries from client.
- No client-side DB mutations for role/mode switching.
- Handle loading state and stale async protection for hydration flows.

## Contract Rules
- Add/maintain DTOs for important endpoints.
- Keep API contracts stable unless intentionally versioned.
- Avoid leaking raw DB row shapes to the client.

## Testing Rules
- Service unit tests for decision logic.
- Controller tests for request validation and orchestration.
- Route integration-style tests for auth + endpoint behavior (via injectable handlers).

## Current Canonical Role Flows
- Role hydration: `GET /api/auth/role-state`
- Mode switch: `PATCH /api/auth/mode`
- Source of truth for role resolution: `lib/server/services/role-service.ts`
