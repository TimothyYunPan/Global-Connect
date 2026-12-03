-- Session fee set by the mentor. Null means not set yet. Stored in USD cents.
-- Booking UI shows this amount; payment is not charged yet.

alter table public.mentor_profiles
  add column if not exists session_price_cents integer;

alter table public.mentor_profiles
  drop constraint if exists mentor_profiles_session_price_cents_check;

alter table public.mentor_profiles
  add constraint mentor_profiles_session_price_cents_check
  check (session_price_cents is null or session_price_cents >= 0);

comment on column public.mentor_profiles.session_price_cents is
  'Mentor-set session fee in USD cents. Null means no fee has been set. Not charged by the app yet.';
