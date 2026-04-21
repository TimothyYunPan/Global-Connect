begin;

-- Allow two mentor listings per user (study vs career) for Discover.
alter table mentor_profiles
  add column if not exists mentor_focus text not null default 'study';

alter table mentor_profiles
  drop constraint if exists mentor_profiles_mentor_focus_check;

alter table mentor_profiles
  add constraint mentor_profiles_mentor_focus_check
  check (mentor_focus in ('study', 'career'));

alter table mentor_profiles
  drop constraint if exists mentor_profiles_profile_id_key;

alter table mentor_profiles
  add constraint mentor_profiles_profile_id_mentor_focus_key unique (profile_id, mentor_focus);

comment on column mentor_profiles.mentor_focus is
  'Discover listing focus: study (升學) or career (求職); one row per user per focus.';

-- Revert per-appointment domain storage; intent is implied by which mentor_profiles row was booked.
alter table appointments
  drop column if exists booking_domain;

commit;
