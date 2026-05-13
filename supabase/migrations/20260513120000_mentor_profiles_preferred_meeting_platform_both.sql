-- Allow mentors to indicate either Google Meet or Zoom is acceptable.
alter table public.mentor_profiles
  drop constraint if exists mentor_profiles_preferred_meeting_platform_check;

alter table public.mentor_profiles
  add constraint mentor_profiles_preferred_meeting_platform_check
    check (
      preferred_meeting_platform is null
      or preferred_meeting_platform in ('google_meet', 'zoom', 'both')
    );
