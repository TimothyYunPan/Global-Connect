-- Pause study/career offering without deleting the listing row (appointments & history stay linked).

alter table public.mentor_profiles
  add column if not exists services_offered boolean not null default true;

comment on column public.mentor_profiles.services_offered is
  'When false, mentor paused this listing (study/career); row and data remain. Discover hides from new bookings.';
