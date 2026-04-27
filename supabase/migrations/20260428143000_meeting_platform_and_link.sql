begin;

alter table public.mentor_profiles
  add column if not exists preferred_meeting_platform text;

alter table public.mentor_profiles
  drop constraint if exists mentor_profiles_preferred_meeting_platform_check;

alter table public.mentor_profiles
  add constraint mentor_profiles_preferred_meeting_platform_check
    check (
      preferred_meeting_platform is null
      or preferred_meeting_platform in ('google_meet', 'zoom')
    );

update public.mentor_profiles
set preferred_meeting_platform = 'google_meet'
where preferred_meeting_platform is null;

alter table public.appointments
  add column if not exists meeting_link text;

commit;
